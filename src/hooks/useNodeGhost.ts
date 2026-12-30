import { useCallback, useEffect, useRef } from "react";
import type { Dispatch } from "react";
import useLatestRef from "./useLatestRef.ts";
import type { StDagAction } from "../store/types.ts";
import { NODE_GHOST_RESET_REACTIVE } from "../store/initialState.ts";
import type {
  LayoutSnapshot,
  NodeGhostOptions,
  NodeGhostRender,
  Site,
  StDagHandle,
  StDagProps,
  StartNodeMoveOptions,
} from "../types/canvas.ts";
import type { Viewport } from "../types/general.ts";
import type { Graph } from "../types/st.ts";
import {
  AUTO_PAN_EDGE_THRESHOLD,
  clampAutoPanViewport,
  getAutoPanVelocity,
  resolveAutoPanSpeed,
  type AutoPanBounds,
} from "../utils/auto-pan.ts";
import { configuredDimensions } from "../utils/nodes.ts";
import type { NodeMoveStart } from "../contexts/StDagContext.tsx";

const NODE_DRAG_THRESHOLD = 4;
const AUTO_PAN_MAX_FRAME_DELTA = 0.05;
const DEFAULT_NODE_GHOST_SIZE = 24;

interface NodeDragSession {
  nodeId: string;
  pointerId: number;
  startClientX: number;
  startClientY: number;
  lastClientX: number;
  lastClientY: number;
  active: boolean;
  nodeGhost?: NodeGhostRender;
  nodeWidth: number;
  nodeHeight: number;
  ghostSize: number;
  bounds: AutoPanBounds | null;
  autoPanFrame: number | null;
  autoPanLastTime: number | null;
  onActivate?: () => void;
  handleMove: (event: PointerEvent) => void;
  handleUp: (event: PointerEvent) => void;
  handleCancel: (event: PointerEvent) => void;
  handleKeyDown: (event: KeyboardEvent) => void;
  handleBlur: () => void;
}

/** 画布向 useNodeGhost 提供的宿主引用与能力，避免 hook 反向依赖 StDag */
export interface NodeGhostDragHost {
  rootRef: { current: HTMLDivElement | null };
  handleRef: { current: StDagHandle | null };
  graphRef: { current: Graph };
  movableRef: { current: StDagProps["movable"] };
  sitesRef: { current: Site[] };
  autoPanOnNodeMoveRef: { current: boolean };
  autoPanSpeedRef: { current: number };
  onMoveRef: { current: StDagProps["onMove"] };
  getLayoutSnapshot: () => LayoutSnapshot | null;
  getViewport: () => Viewport;
  setViewport: (update: Viewport | ((previous: Viewport) => Viewport)) => void;
}

function validPositive(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value > 0;
}

/** 解析节点幽灵最终尺寸：仅取 nodeGhost.size，缺省或非法值回退 24 */
export function resolveNodeGhostSize(config: false | NodeGhostOptions | undefined): number {
  if (config && validPositive(config.size)) return config.size;
  return DEFAULT_NODE_GHOST_SIZE;
}

function findSiteElement(target: EventTarget | null, root: HTMLElement): HTMLElement | null {
  if (!target || typeof target !== "object" || !("closest" in target)) return null;
  const element = (target as Element).closest<HTMLElement>("[data-st-drop-target]");
  if (!element || !root.contains(element)) return null;
  return element;
}

function siteKeyFromTarget(target: EventTarget | null, root: HTMLElement): string | null {
  return findSiteElement(target, root)?.getAttribute("data-st-drop-target") ?? null;
}

function siteKeyAtPoint(clientX: number, clientY: number, root: HTMLElement): string | null {
  if (typeof document === "undefined" || typeof document.elementFromPoint !== "function") {
    return null;
  }
  return siteKeyFromTarget(document.elementFromPoint(clientX, clientY), root);
}

function hasRenderedSite(root: HTMLElement, key: string): boolean {
  const elements = root.querySelectorAll<HTMLElement>("[data-st-drop-target]");
  for (const element of elements) {
    if (element.getAttribute("data-st-drop-target") === key) return true;
  }
  return false;
}

/** 节点拖拽会话与幽灵状态机：指针监听、阈值、DOM 命中、自动平移与提交都集中在这里 */
export default function useNodeGhost(
  nodeGhost: false | NodeGhostOptions | undefined,
  host: NodeGhostDragHost,
  dispatch: Dispatch<StDagAction>,
): NodeMoveStart {
  const nodeGhostRef = useLatestRef(nodeGhost);
  const hostRef = useLatestRef(host);
  const dragSessionRef = useRef<NodeDragSession | null>(null);
  const activeSiteKeyRef = useRef<string | null>(null);

  const cleanupSession = useCallback((session: NodeDragSession) => {
    if (session.autoPanFrame !== null) {
      cancelAnimationFrame(session.autoPanFrame);
      session.autoPanFrame = null;
    }
    session.autoPanLastTime = null;
    window.removeEventListener("pointermove", session.handleMove);
    window.removeEventListener("pointerup", session.handleUp);
    window.removeEventListener("pointercancel", session.handleCancel);
    window.removeEventListener("keydown", session.handleKeyDown);
    window.removeEventListener("blur", session.handleBlur);
  }, []);

  const finishNodeDrag = useCallback(
    (commit: boolean) => {
      const session = dragSessionRef.current;
      if (!session) return;
      dragSessionRef.current = null;
      cleanupSession(session);
      const activeKey = activeSiteKeyRef.current;
      activeSiteKeyRef.current = null;
      let activeSite: Site | null = null;
      if (commit && session.active && activeKey) {
        const { rootRef, sitesRef } = hostRef.current;
        const root = rootRef.current;
        if (root && hasRenderedSite(root, activeKey)) {
          activeSite = sitesRef.current.find((site) => site.key === activeKey) ?? null;
        }
      }
      dispatch({ type: "setReactive", payload: NODE_GHOST_RESET_REACTIVE });
      if (!activeSite) return;
      const { handleRef, onMoveRef } = hostRef.current;
      const nodeId = session.nodeId;
      const pending = handleRef.current?.moveNodeToSite(nodeId, activeSite);
      if (!pending) return;
      void pending.then((result) => {
        onMoveRef.current?.({ nodeId, site: activeSite, result });
      });
    },
    [cleanupSession, dispatch, hostRef],
  );

  const startNodeMove = useCallback<NodeMoveStart>(
    (nodeId, event, options: StartNodeMoveOptions = {}) => {
      const hostNow = hostRef.current;
      if (event.button !== 0 || dragSessionRef.current || !hostNow.movableRef.current) return;
      const node = hostNow.graphRef.current.nodes.find((item) => item.id === nodeId);
      if (!node) return;
      const snapshot = hostNow.getLayoutSnapshot();
      const size = snapshot?.dimensions.get(nodeId) ??
        configuredDimensions(node) ?? {
          width: node.width ?? 0,
          height: node.height ?? 0,
        };
      activeSiteKeyRef.current = null;
      const session: NodeDragSession = {
        nodeId,
        pointerId: event.pointerId,
        startClientX: event.clientX,
        startClientY: event.clientY,
        lastClientX: event.clientX,
        lastClientY: event.clientY,
        active: false,
        nodeGhost: options.nodeGhost,
        nodeWidth: size.width,
        nodeHeight: size.height,
        ghostSize: 0,
        bounds: null,
        autoPanFrame: null,
        autoPanLastTime: null,
        onActivate: options.onActivate,
        handleMove: () => {},
        handleUp: () => {},
        handleCancel: () => {},
        handleKeyDown: () => {},
        handleBlur: () => {},
      };

      const resolveContentBounds = (): AutoPanBounds | null => {
        const snapshot = hostRef.current.getLayoutSnapshot();
        if (!snapshot) return null;
        let minX = Infinity;
        let minY = Infinity;
        let maxX = -Infinity;
        let maxY = -Infinity;
        for (const item of snapshot.graph.nodes) {
          const position = snapshot.positions.get(item.id);
          const size = snapshot.dimensions.get(item.id) ?? configuredDimensions(item);
          if (!position || !size) continue;
          minX = Math.min(minX, position.x);
          minY = Math.min(minY, position.y);
          maxX = Math.max(maxX, position.x + size.width);
          maxY = Math.max(maxY, position.y + size.height);
        }
        for (const route of snapshot.edgeRoutes.values()) {
          for (const point of route) {
            minX = Math.min(minX, point.x);
            minY = Math.min(minY, point.y);
            maxX = Math.max(maxX, point.x);
            maxY = Math.max(maxY, point.y);
          }
        }
        return Number.isFinite(minX) ? { minX, minY, maxX, maxY } : null;
      };

      const applyPointer = (
        clientX: number,
        clientY: number,
        currentViewport: Viewport = hostRef.current.getViewport(),
        eventTarget: EventTarget | null = null,
      ) => {
        const root = hostRef.current.rootRef.current;
        if (!root) return;
        const rect = root.getBoundingClientRect();
        const zoom = currentViewport.zoom || 1;
        const point = {
          x: (clientX - rect.left - currentViewport.x) / zoom,
          y: (clientY - rect.top - currentViewport.y) / zoom,
        };
        const activeKey =
          siteKeyFromTarget(eventTarget, root) ?? siteKeyAtPoint(clientX, clientY, root);
        activeSiteKeyRef.current = activeKey;
        dispatch({
          type: "setReactive",
          payload: {
            isMoving: true,
            nodeGhostId: session.nodeId,
            nodeGhostWidth: session.ghostSize,
            nodeGhostHeight: session.ghostSize,
            nodeGhostOriginWidth: session.nodeWidth,
            nodeGhostOriginHeight: session.nodeHeight,
            nodeGhostX: point.x,
            nodeGhostY: point.y,
            nodeGhostActiveKey: activeKey,
            nodeGhostRender: session.nodeGhost,
          },
        });
      };

      const stopAutoPan = () => {
        if (session.autoPanFrame !== null) {
          cancelAnimationFrame(session.autoPanFrame);
          session.autoPanFrame = null;
        }
        session.autoPanLastTime = null;
      };

      const stepAutoPan = (now: number) => {
        session.autoPanFrame = null;
        const hostNowStep = hostRef.current;
        if (dragSessionRef.current !== session || !hostNowStep.autoPanOnNodeMoveRef.current) {
          session.autoPanLastTime = null;
          return;
        }
        const root = hostNowStep.rootRef.current;
        if (!root) return;
        const rect = root.getBoundingClientRect();
        const velocity = getAutoPanVelocity(
          { x: session.lastClientX - rect.left, y: session.lastClientY - rect.top },
          { width: rect.width, height: rect.height },
          resolveAutoPanSpeed(hostNowStep.autoPanSpeedRef.current),
          AUTO_PAN_EDGE_THRESHOLD,
        );
        if (velocity.x === 0 && velocity.y === 0) {
          session.autoPanLastTime = null;
          return;
        }
        const delta =
          session.autoPanLastTime === null
            ? 0
            : Math.min(
                Math.max((now - session.autoPanLastTime) / 1000, 0),
                AUTO_PAN_MAX_FRAME_DELTA,
              );
        session.autoPanLastTime = now;
        if (delta > 0) {
          const current = hostNowStep.getViewport();
          const next: Viewport = session.bounds
            ? {
                ...current,
                ...clampAutoPanViewport(
                  current,
                  { x: velocity.x * delta, y: velocity.y * delta },
                  session.bounds,
                  current.zoom || 1,
                  { width: rect.width, height: rect.height },
                ),
              }
            : current;
          if (next.x === current.x && next.y === current.y) {
            // 到达内容边界（或没有可用边界）时停止循环，避免空转
            session.autoPanLastTime = null;
            return;
          }
          hostNowStep.setViewport(next);
          // 视口平移后指针下点位变化，用新视口重算幽灵位置与 DOM 命中高亮
          applyPointer(session.lastClientX, session.lastClientY, next);
        }
        session.autoPanFrame = requestAnimationFrame(stepAutoPan);
      };

      const scheduleAutoPan = () => {
        if (!session.active || session.autoPanFrame !== null) return;
        if (!session.bounds || !hostRef.current.autoPanOnNodeMoveRef.current) return;
        session.autoPanLastTime = performance.now();
        session.autoPanFrame = requestAnimationFrame(stepAutoPan);
      };

      const refreshDragContext = () => {
        if (!session.bounds) session.bounds = resolveContentBounds();
      };

      session.handleMove = (moveEvent: PointerEvent) => {
        if (moveEvent.pointerId !== session.pointerId) return;
        session.lastClientX = moveEvent.clientX;
        session.lastClientY = moveEvent.clientY;
        if (!session.active) {
          const dx = moveEvent.clientX - session.startClientX;
          const dy = moveEvent.clientY - session.startClientY;
          if (dx * dx + dy * dy < NODE_DRAG_THRESHOLD * NODE_DRAG_THRESHOLD) return;
          session.active = true;
          session.bounds = resolveContentBounds();
          session.ghostSize = resolveNodeGhostSize(nodeGhostRef.current);
          session.onActivate?.();
        }
        // 布局可能在拖拽开始后才就绪，后续移动时补算包围盒
        refreshDragContext();
        applyPointer(moveEvent.clientX, moveEvent.clientY, undefined, moveEvent.target);
        scheduleAutoPan();
      };
      session.handleUp = (upEvent: PointerEvent) => {
        if (upEvent.pointerId !== session.pointerId) return;
        finishNodeDrag(true);
      };
      session.handleCancel = (cancelEvent: PointerEvent) => {
        if (cancelEvent.pointerId !== session.pointerId) return;
        finishNodeDrag(false);
      };
      session.handleKeyDown = (keyEvent: KeyboardEvent) => {
        if (keyEvent.key === "Escape") finishNodeDrag(false);
      };
      session.handleBlur = () => stopAutoPan();

      dragSessionRef.current = session;
      window.addEventListener("pointermove", session.handleMove);
      window.addEventListener("pointerup", session.handleUp);
      window.addEventListener("pointercancel", session.handleCancel);
      window.addEventListener("keydown", session.handleKeyDown);
      window.addEventListener("blur", session.handleBlur);
    },
    [dispatch, finishNodeDrag, hostRef, nodeGhostRef],
  );

  useEffect(() => {
    return () => {
      const session = dragSessionRef.current;
      if (!session) return;
      dragSessionRef.current = null;
      cleanupSession(session);
      activeSiteKeyRef.current = null;
      dispatch({ type: "setReactive", payload: NODE_GHOST_RESET_REACTIVE });
    };
  }, [cleanupSession, dispatch]);

  return startNodeMove;
}
