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
import { DEFAULT_SITE_SIZE } from "../utils/drop-targets.ts";
import { configuredDimensions } from "../utils/nodes.ts";
import { filterSitesByNodeId } from "../utils/insertion-sites.ts";
import type { NodeMoveStart } from "../contexts/StDagContext.tsx";

const NODE_DRAG_THRESHOLD = 4;
const AUTO_PAN_MAX_FRAME_DELTA = 0.05;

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
  hitRadius: number;
  sites: Site[];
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
  resolvedDropSitesRef: { current: { size: number } | null };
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

/** 解析节点幽灵尺寸：优先 nodeGhost.size，否则 min(节点短边, dropSites.size ?? 24) */
export function resolveNodeGhostSize(
  config: false | NodeGhostOptions | undefined,
  nodeWidth: number,
  nodeHeight: number,
  targetSiteSize: number,
): number {
  if (config && validPositive(config.size)) return config.size;
  return Math.min(nodeWidth, nodeHeight, targetSiteSize);
}

/** 节点拖拽会话与幽灵状态机：指针监听、阈值、命中、自动平移与提交都集中在这里 */
export default function useNodeGhost(
  nodeGhost: false | NodeGhostOptions | undefined,
  host: NodeGhostDragHost,
  dispatch: Dispatch<StDagAction>,
): NodeMoveStart {
  const nodeGhostRef = useLatestRef(nodeGhost);
  const hostRef = useLatestRef(host);
  const dragSessionRef = useRef<NodeDragSession | null>(null);
  const activeSiteRef = useRef<Site | null>(null);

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
      const activeSite = activeSiteRef.current;
      activeSiteRef.current = null;
      dispatch({ type: "setReactive", payload: NODE_GHOST_RESET_REACTIVE });
      if (!commit || !session.active || !activeSite) return;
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
        hitRadius: DEFAULT_SITE_SIZE / 2,
        sites: [],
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

      const resolveSites = () => {
        const resolved = hostRef.current.resolvedDropSitesRef.current;
        if (!resolved) return [];
        session.hitRadius = resolved.size / 2;
        return filterSitesByNodeId(
          hostRef.current.sitesRef.current,
          nodeId,
          hostRef.current.graphRef.current,
        );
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
      ) => {
        const root = hostRef.current.rootRef.current;
        if (!root) return;
        const rect = root.getBoundingClientRect();
        const zoom = currentViewport.zoom || 1;
        const point = {
          x: (clientX - rect.left - currentViewport.x) / zoom,
          y: (clientY - rect.top - currentViewport.y) / zoom,
        };
        let activeSite: Site | null = null;
        let nearest = session.hitRadius * session.hitRadius;
        for (const site of session.sites) {
          const dx = site.point.x - point.x;
          const dy = site.point.y - point.y;
          const distance = dx * dx + dy * dy;
          if (distance <= nearest) {
            nearest = distance;
            activeSite = site;
          }
        }
        activeSiteRef.current = activeSite;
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
            nodeGhostActiveKey: activeSite?.key ?? null,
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
          // 视口平移后指针下的图坐标和落点命中都变了，用新视口重算幽灵位置与高亮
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
        if (session.sites.length === 0) session.sites = resolveSites();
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
          session.sites = resolveSites();
          const hostActive = hostRef.current;
          const targetSiteSize = hostActive.resolvedDropSitesRef.current?.size ?? DEFAULT_SITE_SIZE;
          session.ghostSize = resolveNodeGhostSize(
            nodeGhostRef.current,
            session.nodeWidth,
            session.nodeHeight,
            targetSiteSize,
          );
          session.onActivate?.();
        }
        // 布局或点位可能在拖拽开始后才就绪，后续移动时补算包围盒与可命中点位
        refreshDragContext();
        applyPointer(moveEvent.clientX, moveEvent.clientY);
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
      activeSiteRef.current = null;
      dispatch({ type: "setReactive", payload: NODE_GHOST_RESET_REACTIVE });
    };
  }, [cleanupSession, dispatch]);

  return startNodeMove;
}
