import {
  useCallback,
  useContext,
  useEffect,
  useId,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from "react";
import type { CSSProperties, PointerEvent as ReactPointerEvent } from "react";
import StDagProvider from "../components/StDagProvider.tsx";
import DropTargetsLayer, { resolveMarkerSize } from "../additional-components/DropTargetsLayer.tsx";
import EdgeRenderer from "./EdgeRenderer.tsx";
import NodeRenderer from "./NodeRenderer.tsx";
import { StDagContext, type StDagContextValue } from "../contexts/StDagContext.tsx";
import { StDagStoreContext, useStDagStore } from "../contexts/StDagStoreContext.tsx";
import useLatestRef from "../hooks/useLatestRef.ts";
import type {
  FitViewOptions,
  Padding,
  StDagMovePreview,
  StDagEditOutcome,
  StDagEditResult,
  StDagHandle,
  StDagSite,
  StDagLayoutSnapshot,
  StDagPositionedNode,
  StDagProps,
  StDagStartNodeMoveOptions,
  StDagViewport,
} from "../types/canvas.ts";
import type { XYPosition } from "../types/general.ts";
import type {
  StDagBranchOrder,
  StDagDimensions,
  StDagLayoutEngine,
  StDagLayoutResult,
  StDagLayoutStatus,
} from "../types/layout.ts";
import type { StDagDirection, StDagGraph, StDagNode, StDagValidation } from "../types/st.ts";
import { stDagLayoutEngine } from "../utils/layout/default.ts";
import {
  AUTO_PAN_EDGE_THRESHOLD,
  clampAutoPanViewport,
  DEFAULT_AUTO_PAN_SPEED,
  getAutoPanVelocity,
  resolveAutoPanSpeed,
  type AutoPanBounds,
} from "../utils/auto-pan.ts";
import { collectNodeStructures, createNodeStructureFallback } from "../utils/node-structure.ts";
import { createPlanarityChecker } from "../utils/planarity.ts";
import { validateStDag } from "../utils/validate.ts";
import { insertNodeAtSiteWith, moveNodeToSiteWith } from "../utils/drop-actions.ts";
import { dropTargetEnabledTokens, filterDropTargetSites } from "../utils/drop-targets.ts";
import { getMoveSites } from "../utils/insertion-sites.ts";
import {
  deleteNodes as deleteNodesEdit,
  insertNodeAfterNode as insertNodeAfterNodeEdit,
  insertNodeBeforeNode as insertNodeBeforeNodeEdit,
  insertNodeOnEdge as insertNodeOnEdgeEdit,
  insertNodeParallelToNode as insertNodeParallelToNodeEdit,
  insertParallelBranch as insertParallelBranchEdit,
  moveNodeAfterNode as moveNodeAfterNodeEdit,
  moveNodeBeforeNode as moveNodeBeforeNodeEdit,
  moveNodeToEdge as moveNodeToEdgeEdit,
  moveNodeToParallelAnchor as moveNodeToParallelAnchorEdit,
  moveNodeToParallelBranch as moveNodeToParallelBranchEdit,
} from "../utils/editing.ts";
import { buildLayoutStructure, withBranchInserted } from "../utils/layout/structure.ts";

const DEFAULT_RANK_GAP = 120;
const DEFAULT_NODE_GAP = 16;
const DEFAULT_MIN_ZOOM = 0.5;
const DEFAULT_MAX_ZOOM = 2;
const DEFAULT_FIT_PADDING = 32;
const DEFAULT_MARKER_SIZE = 24;
const NODE_DRAG_THRESHOLD = 4;
const AUTO_PAN_MAX_FRAME_DELTA = 0.05;
const WHEEL_ZOOM_SPEED = 0.0015;
const CENTER_ZOOM_STEP = 1.2;
const ZOOM_PRECISION = 1e4;
const defaultPlanarityChecker = createPlanarityChecker();

interface ActiveLayout {
  graph: StDagGraph;
  dimensions: Map<string, StDagDimensions>;
  optionsKey: string;
  engine: StDagLayoutEngine;
  result: StDagLayoutResult;
}

interface PanState {
  pointerId: number;
  startX: number;
  startY: number;
  originX: number;
  originY: number;
}

interface NodeDragSession {
  nodeId: string;
  pointerId: number;
  startClientX: number;
  startClientY: number;
  lastClientX: number;
  lastClientY: number;
  active: boolean;
  preview?: StDagMovePreview;
  width: number;
  height: number;
  hitRadius: number;
  sites: StDagSite[];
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

interface MoveDragState {
  nodeId: string;
  point: XYPosition;
  sites: StDagSite[];
  activeKey: string | null;
  preview?: StDagMovePreview;
  width: number;
  height: number;
}

type StDagBaseHandle = Omit<StDagHandle, "moveNodeToSite" | "insertNodeAtSite">;

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

// 离散缩放收敛到 4 位小数，避免浮点尾数进入视口状态；滚轮连续缩放保留原始精度
function roundZoom(zoom: number): number {
  return Math.round(zoom * ZOOM_PRECISION) / ZOOM_PRECISION;
}

function layoutOptionsKey(
  direction: StDagProps["direction"],
  rankGap: number,
  nodeGap: number,
  crossAlign: StDagProps["crossAlign"],
  mainAlign: StDagProps["mainAlign"],
): string {
  return `${direction ?? "LR"}|${rankGap}|${nodeGap}|${crossAlign ?? "center"}|${mainAlign ?? "source"}`;
}

function resolvePaddingValue(
  field: keyof Padding,
  defaults: Padding | undefined,
  options: Padding | undefined,
): number {
  const value = options?.[field] ?? defaults?.[field];
  return typeof value === "number" && Number.isFinite(value)
    ? Math.max(0, value)
    : DEFAULT_FIT_PADDING;
}

function normalizePadding(padding: Padding | number | undefined): Padding | undefined {
  if (typeof padding !== "number") return padding;
  return { source: padding, target: padding, start: padding, end: padding };
}

/** 把流向语义的四向留白映射为屏幕物理边距；start/end 不随 direction 翻转 */
function resolveFitViewPadding(
  direction: StDagDirection,
  defaults: Padding | number | undefined,
  options: Padding | number | undefined,
) {
  const defaultPadding = normalizePadding(defaults);
  const optionPadding = normalizePadding(options);
  const source = resolvePaddingValue("source", defaultPadding, optionPadding);
  const target = resolvePaddingValue("target", defaultPadding, optionPadding);
  const start = resolvePaddingValue("start", defaultPadding, optionPadding);
  const end = resolvePaddingValue("end", defaultPadding, optionPadding);
  switch (direction) {
    case "LR":
      return { top: start, right: target, bottom: end, left: source };
    case "RL":
      return { top: start, right: source, bottom: end, left: target };
    case "TB":
      return { top: source, right: end, bottom: target, left: start };
    case "BT":
      return { top: target, right: end, bottom: source, left: start };
  }
}

function sameDimensions(
  first: ReadonlyMap<string, StDagDimensions>,
  second: ReadonlyMap<string, StDagDimensions>,
): boolean {
  if (first.size !== second.size) return false;
  for (const [id, size] of first) {
    const other = second.get(id);
    if (!other || other.width !== size.width || other.height !== size.height) return false;
  }
  return true;
}

function isFiniteDimension(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0;
}

function readDimensions(width: unknown, height: unknown): StDagDimensions | undefined {
  if (!isFiniteDimension(width) || !isFiniteDimension(height)) return undefined;
  return { width, height };
}

// 参考 xyflow：尺寸是否“已知”看定义而非 > 0；0 是合法尺寸，但 DOM 测量仍只采纳正数。
function configuredDimensions(node: StDagNode): StDagDimensions | undefined {
  return (
    readDimensions(node.measured?.width, node.measured?.height) ??
    readDimensions(node.width, node.height) ??
    readDimensions(node.initialWidth, node.initialHeight)
  );
}

function resolveDimensions(
  nodes: StDagNode[],
  measured: ReadonlyMap<string, StDagDimensions>,
): Map<string, StDagDimensions> {
  const next = new Map<string, StDagDimensions>();
  for (const node of nodes) {
    const size = measured.get(node.id) ?? configuredDimensions(node);
    if (size) next.set(node.id, size);
  }
  return next;
}

/**
 * 基于 nodes/edges 的 stDAG 画布骨架。
 *
 * 渲染链路：本地图状态 -> validateStDag -> layoutEngine -> 仅渲染 certified 结果。
 * 不依赖旧 store；节点/边的编辑通过 ref 方法走「候选图 -> 校验 -> 布局 -> 提交」事务。
 */
function StDagInner({
  ref,
  nodes: nodesProp,
  edges: edgesProp,
  defaultNodes,
  defaultEdges,
  nodeTypes,
  edgeStates,
  direction = "LR",
  rankGap = DEFAULT_RANK_GAP,
  nodeGap = DEFAULT_NODE_GAP,
  crossAlign = "center",
  mainAlign = "source",
  layoutEngine,
  planarity,
  width,
  height,
  minZoom = DEFAULT_MIN_ZOOM,
  maxZoom = DEFAULT_MAX_ZOOM,
  fitView: fitViewOnInit = false,
  deletable = false,
  movable = false,
  moveSource = "node",
  moveSites,
  movePreview,
  autoPanOnNodeMove = true,
  autoPanSpeed = DEFAULT_AUTO_PAN_SPEED,
  children,
  id,
  style,
  className,
  onLayoutStatus,
  onSelectionChange,
  onGraphChange,
  onMove,
}: StDagProps) {
  const store = useStDagStore();
  const reactId = useId();
  const uid = id ?? `st-dag-${reactId.replace(/:/g, "")}`;
  const engine = layoutEngine ?? stDagLayoutEngine;
  const checker = planarity ?? defaultPlanarityChecker;

  const controlled = nodesProp !== undefined || edgesProp !== undefined;
  const nodes = controlled ? (nodesProp ?? []) : (defaultNodes ?? []);
  const edges = controlled ? (edgesProp ?? []) : (defaultEdges ?? []);

  const [graph, setGraph] = useState<StDagGraph>(() => ({ nodes, edges }));
  const graphRef = useRef(graph);
  graphRef.current = graph;

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selectedIdRef = useRef(selectedId);
  selectedIdRef.current = selectedId;

  const [dimensions, setDimensions] = useState<Map<string, StDagDimensions>>(() => new Map());
  const [containerSize, setContainerSize] = useState({ width: 0, height: 0 });
  const [viewport, setViewport] = useState<StDagViewport>({ x: 0, y: 0, zoom: 1 });
  const viewportRef = useRef(viewport);
  viewportRef.current = viewport;
  const fitViewDefaultsRef = useLatestRef<FitViewOptions | undefined>(
    typeof fitViewOnInit === "object" ? fitViewOnInit : undefined,
  );

  const [layout, setLayout] = useState<ActiveLayout | null>(null);
  const layoutRef = useRef(layout);
  layoutRef.current = layout;
  const [layoutError, setLayoutError] = useState<StDagLayoutStatus | null>(null);
  const [pending, setPending] = useState(false);
  const layoutRequestRef = useRef(0);

  const [panning, setPanning] = useState(false);
  const panStateRef = useRef<PanState | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const didInitialFitRef = useRef(false);
  const handleRef = useRef<StDagHandle | null>(null);
  const [dragState, setDragState] = useState<MoveDragState | null>(null);
  const dragStateRef = useRef<MoveDragState | null>(null);
  const dragSessionRef = useRef<NodeDragSession | null>(null);
  const activeSiteRef = useRef<StDagSite | null>(null);

  const canvasSize = useMemo(
    () => ({ width: width ?? containerSize.width, height: height ?? containerSize.height }),
    [containerSize.height, containerSize.width, height, width],
  );

  const nodeStructures = useMemo(
    () => collectNodeStructures(graph, layout?.result.branchOrder),
    [graph, layout],
  );

  const deletableRef = useLatestRef(deletable);
  const movableRef = useLatestRef(movable);
  const onLayoutStatusRef = useLatestRef(onLayoutStatus);
  const onSelectionChangeRef = useLatestRef(onSelectionChange);
  const onGraphChangeRef = useLatestRef(onGraphChange);
  const onMoveRef = useLatestRef(onMove);
  const moveSitesRef = useLatestRef(moveSites);
  const autoPanOnNodeMoveRef = useLatestRef(autoPanOnNodeMove);
  const autoPanSpeedRef = useLatestRef(autoPanSpeed);

  // 受控模式（nodes/edges）下引用变化时同步；非受控模式（defaultNodes/defaultEdges）仅初始化。
  const propsGraphRef = useRef({ nodes: nodesProp, edges: edgesProp });
  useEffect(() => {
    if (!controlled) return;
    const previous = propsGraphRef.current;
    if (previous.nodes === nodesProp && previous.edges === edgesProp) return;
    propsGraphRef.current = { nodes: nodesProp, edges: edgesProp };
    const next = { nodes: nodesProp ?? [], edges: edgesProp ?? [] };
    graphRef.current = next;
    setGraph(next);
  }, [controlled, nodesProp, edgesProp]);

  useEffect(() => {
    const element = rootRef.current;
    if (!element || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      const borderBox = entry.borderBoxSize?.[0];
      const next = {
        width: borderBox ? borderBox.inlineSize : entry.contentRect.width,
        height: borderBox ? borderBox.blockSize : entry.contentRect.height,
      };
      setContainerSize((previous) =>
        previous.width === next.width && previous.height === next.height ? previous : next,
      );
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const validation = useMemo<StDagValidation>(
    () => validateStDag(graph, { planarity: checker }),
    [checker, graph],
  );

  const layoutDimensions = useMemo(
    () => resolveDimensions(graph.nodes, dimensions),
    [dimensions, graph.nodes],
  );
  const dimensionsReady = graph.nodes.length > 0 && layoutDimensions.size === graph.nodes.length;
  const optionsKey = layoutOptionsKey(direction, rankGap, nodeGap, crossAlign, mainAlign);

  useEffect(() => {
    if (!validation.ok || !dimensionsReady) {
      layoutRequestRef.current += 1;
      setLayout(null);
      setLayoutError(null);
      setPending(false);
      return;
    }

    const existing = layoutRef.current;
    if (
      existing &&
      existing.graph === graph &&
      existing.engine === engine &&
      existing.optionsKey === optionsKey &&
      sameDimensions(existing.dimensions, layoutDimensions)
    ) {
      setPending(false);
      return;
    }

    const requestId = ++layoutRequestRef.current;
    setPending(true);
    setLayoutError(null);
    let cancelled = false;

    void (async () => {
      try {
        const result = await engine({
          nodes: graph.nodes,
          edges: graph.edges,
          dimensions: layoutDimensions,
          options: { direction, rankGap, nodeGap, crossAlign, mainAlign },
          branchOrder: layoutRef.current?.result.branchOrder,
        });
        if (cancelled || requestId !== layoutRequestRef.current) return;

        onLayoutStatusRef.current?.(result.status);
        if (result.status.certified) {
          setLayout({
            graph,
            dimensions: layoutDimensions,
            optionsKey,
            engine,
            result,
          });
          setLayoutError(null);
        } else {
          setLayout(null);
          setLayoutError(result.status);
        }
      } catch (error) {
        if (cancelled || requestId !== layoutRequestRef.current) return;
        const reason = error instanceof Error ? error.message : String(error);
        const status: StDagLayoutStatus = {
          certified: false,
          reason: `布局引擎执行失败：${reason}`,
        };
        onLayoutStatusRef.current?.(status);
        setLayout(null);
        setLayoutError(status);
      } finally {
        if (!cancelled && requestId === layoutRequestRef.current) setPending(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [
    crossAlign,
    dimensionsReady,
    direction,
    graph,
    layoutDimensions,
    engine,
    mainAlign,
    nodeGap,
    onLayoutStatusRef,
    optionsKey,
    rankGap,
    validation,
  ]);

  const certifiedLayout =
    layout && layout.graph === graph && layout.result.status.certified ? layout.result : null;

  const handleMeasure = useCallback((id: string, size: StDagDimensions) => {
    if (!Number.isFinite(size.width) || !Number.isFinite(size.height)) return;
    if (size.width <= 0 || size.height <= 0) return;
    const measured = { width: Math.round(size.width), height: Math.round(size.height) };
    setDimensions((previous) => {
      const existing = previous.get(id);
      if (existing && existing.width === measured.width && existing.height === measured.height) {
        return previous;
      }
      const next = new Map(previous);
      next.set(id, measured);
      return next;
    });
  }, []);

  const handleSelectNode = useCallback(
    (id: string) => {
      if (selectedIdRef.current === id) return;
      selectedIdRef.current = id;
      setSelectedId(id);
      onSelectionChangeRef.current?.(id);
    },
    [onSelectionChangeRef],
  );

  const clearSelection = useCallback(() => {
    if (selectedIdRef.current === null) return;
    selectedIdRef.current = null;
    setSelectedId(null);
    onSelectionChangeRef.current?.(null);
  }, [onSelectionChangeRef]);

  const getPositionedNodes = useCallback((): StDagPositionedNode[] => {
    const positions = layoutRef.current?.result.positions;
    return graphRef.current.nodes.map((node) => ({
      ...node,
      position: positions?.get(node.id) ?? { x: 0, y: 0 },
      selected: selectedIdRef.current === node.id,
      measured: dimensions.get(node.id),
    }));
  }, [dimensions]);

  const fitViewInternal = useCallback(
    (options: FitViewOptions = {}): boolean => {
      const active = layoutRef.current;
      if (!active || !active.result.status.certified) return false;

      const canvasWidth = canvasSize.width;
      const canvasHeight = canvasSize.height;
      if (canvasWidth <= 0 || canvasHeight <= 0) return false;

      let minX = Infinity;
      let minY = Infinity;
      let maxX = -Infinity;
      let maxY = -Infinity;
      for (const node of active.graph.nodes) {
        const position = active.result.positions.get(node.id);
        if (!position) continue;
        const size = active.dimensions.get(node.id) ?? configuredDimensions(node);
        if (!size) return false;
        minX = Math.min(minX, position.x);
        minY = Math.min(minY, position.y);
        maxX = Math.max(maxX, position.x + size.width);
        maxY = Math.max(maxY, position.y + size.height);
      }
      if (!Number.isFinite(minX) || !Number.isFinite(minY)) return false;

      const padding = resolveFitViewPadding(
        direction,
        fitViewDefaultsRef.current?.padding,
        options.padding,
      );
      const innerWidth = Math.max(0, canvasWidth - padding.left - padding.right);
      const innerHeight = Math.max(0, canvasHeight - padding.top - padding.bottom);
      const contentWidth = Math.max(1, maxX - minX);
      const contentHeight = Math.max(1, maxY - minY);
      const zoom = clamp(
        roundZoom(
          Math.min(
            Math.max(1, innerWidth) / contentWidth,
            Math.max(1, innerHeight) / contentHeight,
          ),
        ),
        minZoom,
        maxZoom,
      );
      setViewport({
        zoom,
        x: padding.left + (innerWidth - contentWidth * zoom) / 2 - minX * zoom,
        y: padding.top + (innerHeight - contentHeight * zoom) / 2 - minY * zoom,
      });
      return true;
    },
    [canvasSize.height, canvasSize.width, direction, fitViewDefaultsRef, maxZoom, minZoom],
  );

  const fitView = useCallback(
    (options?: FitViewOptions) => {
      fitViewInternal(options);
    },
    [fitViewInternal],
  );

  const zoomAtCenter = useCallback(
    (factor: number) => {
      const centerX = canvasSize.width / 2;
      const centerY = canvasSize.height / 2;
      setViewport((previous) => {
        const nextZoom = clamp(roundZoom(previous.zoom * factor), minZoom, maxZoom);
        if (nextZoom === previous.zoom) return previous;
        const scale = nextZoom / previous.zoom;
        return {
          zoom: nextZoom,
          x: centerX - (centerX - previous.x) * scale,
          y: centerY - (centerY - previous.y) * scale,
        };
      });
    },
    [canvasSize.height, canvasSize.width, maxZoom, minZoom],
  );

  const zoomIn = useCallback(() => zoomAtCenter(CENTER_ZOOM_STEP), [zoomAtCenter]);
  const zoomOut = useCallback(() => zoomAtCenter(1 / CENTER_ZOOM_STEP), [zoomAtCenter]);

  const getViewport = useCallback(() => viewportRef.current, []);
  const getGraph = useCallback(() => graphRef.current, []);

  const getLayoutSnapshot = useCallback((): StDagLayoutSnapshot | null => {
    const active = layoutRef.current;
    if (!active || active.graph !== graphRef.current || !active.result.status.certified)
      return null;
    return {
      graph: active.graph,
      positions: active.result.positions,
      dimensions: active.dimensions,
      edgeRoutes: active.result.routes,
    };
  }, []);

  const finishNodeDrag = useCallback(
    (commit: boolean) => {
      const session = dragSessionRef.current;
      if (!session) return;
      dragSessionRef.current = null;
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
      const activeSite = activeSiteRef.current;
      activeSiteRef.current = null;
      dragStateRef.current = null;
      setDragState(null);
      if (!commit || !session.active || !activeSite) return;
      const nodeId = session.nodeId;
      const pending = handleRef.current?.moveNodeToSite(nodeId, activeSite);
      if (!pending) return;
      void pending.then((result) => {
        onMoveRef.current?.({ nodeId, site: activeSite, result });
      });
    },
    [onMoveRef],
  );

  const startNodeMove = useCallback(
    (
      nodeId: string,
      event: { clientX: number; clientY: number; pointerId: number; button: number },
      options?: StDagStartNodeMoveOptions,
    ) => {
      if (event.button !== 0 || dragSessionRef.current || !movableRef.current) return;
      const node = graphRef.current.nodes.find((item) => item.id === nodeId);
      if (!node) return;
      const snapshot = getLayoutSnapshot();
      const size = snapshot?.dimensions.get(nodeId) ??
        configuredDimensions(node) ?? { width: node.width ?? 0, height: node.height ?? 0 };
      const session: NodeDragSession = {
        nodeId,
        pointerId: event.pointerId,
        startClientX: event.clientX,
        startClientY: event.clientY,
        lastClientX: event.clientX,
        lastClientY: event.clientY,
        active: false,
        preview: options?.preview,
        width: size.width,
        height: size.height,
        hitRadius: DEFAULT_MARKER_SIZE / 2,
        sites: [],
        bounds: null,
        autoPanFrame: null,
        autoPanLastTime: null,
        onActivate: options?.onActivate,
        handleMove: () => {},
        handleUp: () => {},
        handleCancel: () => {},
        handleKeyDown: () => {},
        handleBlur: () => {},
      };

      const resolveSites = () => {
        const targets = moveSitesRef.current;
        if (targets === false) return [];
        const enabled = targets?.enabled;
        const markerSize = resolveMarkerSize(targets?.markerSize);
        session.hitRadius = (markerSize ?? DEFAULT_MARKER_SIZE) / 2;
        const activeSnapshot = getLayoutSnapshot();
        if (!activeSnapshot) return [];
        const raw = getMoveSites(activeSnapshot, nodeId, {
          markerSize,
          branchSlots: dropTargetEnabledTokens(enabled).cross,
        });
        return filterDropTargetSites(raw, enabled, "move");
      };

      const resolveContentBounds = (): AutoPanBounds | null => {
        const active = layoutRef.current;
        if (!active || !active.result.status.certified) return null;
        let minX = Infinity;
        let minY = Infinity;
        let maxX = -Infinity;
        let maxY = -Infinity;
        for (const node of active.graph.nodes) {
          const position = active.result.positions.get(node.id);
          const size = active.dimensions.get(node.id) ?? configuredDimensions(node);
          if (!position || !size) continue;
          minX = Math.min(minX, position.x);
          minY = Math.min(minY, position.y);
          maxX = Math.max(maxX, position.x + size.width);
          maxY = Math.max(maxY, position.y + size.height);
        }
        for (const route of active.result.routes.values()) {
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
        currentViewport: StDagViewport = viewportRef.current,
      ) => {
        const root = rootRef.current;
        if (!root) return;
        const rect = root.getBoundingClientRect();
        const zoom = currentViewport.zoom || 1;
        const point = {
          x: (clientX - rect.left - currentViewport.x) / zoom,
          y: (clientY - rect.top - currentViewport.y) / zoom,
        };
        let activeSite: StDagSite | null = null;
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
        const nextState: MoveDragState = {
          nodeId,
          point,
          sites: session.sites,
          activeKey: activeSite?.key ?? null,
          preview: session.preview,
          width: session.width,
          height: session.height,
        };
        dragStateRef.current = nextState;
        setDragState(nextState);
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
        if (dragSessionRef.current !== session || !autoPanOnNodeMoveRef.current) {
          session.autoPanLastTime = null;
          return;
        }
        const root = rootRef.current;
        if (!root) return;
        const rect = root.getBoundingClientRect();
        const velocity = getAutoPanVelocity(
          { x: session.lastClientX - rect.left, y: session.lastClientY - rect.top },
          { width: rect.width, height: rect.height },
          resolveAutoPanSpeed(autoPanSpeedRef.current),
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
          const current = viewportRef.current;
          const next: StDagViewport = session.bounds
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
          viewportRef.current = next;
          setViewport(next);
          // 视口平移后指针下的图坐标和落点命中都变了，用新视口重算预览与高亮
          applyPointer(session.lastClientX, session.lastClientY, next);
        }
        session.autoPanFrame = requestAnimationFrame(stepAutoPan);
      };

      const scheduleAutoPan = () => {
        if (!session.active || session.autoPanFrame !== null) return;
        if (!session.bounds || !autoPanOnNodeMoveRef.current) return;
        session.autoPanLastTime = performance.now();
        session.autoPanFrame = requestAnimationFrame(stepAutoPan);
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
          session.onActivate?.();
        }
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
    [finishNodeDrag, getLayoutSnapshot, moveSitesRef],
  );

  useEffect(() => {
    return () => {
      const session = dragSessionRef.current;
      if (!session) return;
      dragSessionRef.current = null;
      if (session.autoPanFrame !== null) cancelAnimationFrame(session.autoPanFrame);
      window.removeEventListener("pointermove", session.handleMove);
      window.removeEventListener("pointerup", session.handleUp);
      window.removeEventListener("pointercancel", session.handleCancel);
      window.removeEventListener("keydown", session.handleKeyDown);
      window.removeEventListener("blur", session.handleBlur);
    };
  }, []);

  useEffect(() => {
    if (!fitViewOnInit || didInitialFitRef.current || !certifiedLayout) return;
    if (!fitViewInternal()) return;
    didInitialFitRef.current = true;
  }, [certifiedLayout, fitViewInternal, fitViewOnInit]);

  useEffect(() => {
    const element = rootRef.current;
    if (!element) return;

    const handleWheel = (event: WheelEvent) => {
      event.preventDefault();
      const rect = element.getBoundingClientRect();
      const mouseX = event.clientX - rect.left;
      const mouseY = event.clientY - rect.top;
      setViewport((previous) => {
        const nextZoom = clamp(
          previous.zoom * Math.exp(-event.deltaY * WHEEL_ZOOM_SPEED),
          minZoom,
          maxZoom,
        );
        if (nextZoom === previous.zoom) return previous;
        const scale = nextZoom / previous.zoom;
        return {
          zoom: nextZoom,
          x: mouseX - (mouseX - previous.x) * scale,
          y: mouseY - (mouseY - previous.y) * scale,
        };
      });
    };

    element.addEventListener("wheel", handleWheel, { passive: false });
    return () => element.removeEventListener("wheel", handleWheel);
  }, [maxZoom, minZoom]);

  const handlePointerDown = useCallback((event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    if ((event.target as Element).closest("[data-st-node]")) return;

    panStateRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      originX: viewportRef.current.x,
      originY: viewportRef.current.y,
    };
    setPanning(true);
    if (typeof event.currentTarget.setPointerCapture === "function") {
      event.currentTarget.setPointerCapture(event.pointerId);
    }
  }, []);

  const handlePointerMove = useCallback((event: ReactPointerEvent<HTMLDivElement>) => {
    const pan = panStateRef.current;
    if (!pan || pan.pointerId !== event.pointerId) return;
    setViewport((previous) => ({
      ...previous,
      x: pan.originX + event.clientX - pan.startX,
      y: pan.originY + event.clientY - pan.startY,
    }));
  }, []);

  const handlePointerEnd = useCallback((event: ReactPointerEvent<HTMLDivElement>) => {
    const pan = panStateRef.current;
    if (!pan || pan.pointerId !== event.pointerId) return;
    panStateRef.current = null;
    setPanning(false);
    if (
      typeof event.currentTarget.hasPointerCapture === "function" &&
      event.currentTarget.hasPointerCapture(event.pointerId)
    ) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  }, []);

  const performEdit = useCallback(
    async (outcome: StDagEditOutcome, branchOrder?: StDagBranchOrder): Promise<StDagEditResult> => {
      if (!outcome.ok) {
        return { ok: false, code: outcome.code, reason: outcome.message };
      }

      const startGraph = graphRef.current;
      const candidate: StDagGraph = { nodes: outcome.nodes, edges: outcome.edges };
      const candidateValidation = validateStDag(candidate, { planarity: checker });
      if (!candidateValidation.ok) {
        return {
          ok: false,
          code: "invalid-graph",
          reason: "编辑后的图未通过 stDAG 校验",
          validation: candidateValidation,
        };
      }

      try {
        const candidateDimensions = resolveDimensions(candidate.nodes, dimensions);
        if (candidateDimensions.size !== candidate.nodes.length) {
          return {
            ok: false,
            code: "layout-failed",
            reason: "编辑后的图存在未确定尺寸的节点，请先配置 width/height 或等待节点测量完成",
            validation: candidateValidation,
          };
        }
        const result = await engine({
          nodes: candidate.nodes,
          edges: candidate.edges,
          dimensions: candidateDimensions,
          options: { direction, rankGap, nodeGap, crossAlign, mainAlign },
          branchOrder: branchOrder ?? layoutRef.current?.result.branchOrder,
        });

        if (graphRef.current !== startGraph) {
          return { ok: false, code: "graph-changed", reason: "图在布局期间发生变化，编辑已取消" };
        }
        if (!result.status.certified) {
          onLayoutStatusRef.current?.(result.status);
          return {
            ok: false,
            code: "layout-failed",
            reason: result.status.reason ?? "布局结果未通过几何认证",
            validation: candidateValidation,
            layoutStatus: result.status,
          };
        }

        const nextGraph = candidate;
        graphRef.current = nextGraph;
        setGraph(nextGraph);
        setLayout({
          graph: nextGraph,
          dimensions: candidateDimensions,
          optionsKey,
          engine,
          result,
        });
        setLayoutError(null);
        setPending(false);
        onLayoutStatusRef.current?.(result.status);
        onGraphChangeRef.current?.(nextGraph);
        return { ok: true, graph: nextGraph };
      } catch (error) {
        const reason = error instanceof Error ? error.message : String(error);
        const status: StDagLayoutStatus = {
          certified: false,
          reason: `布局引擎执行失败：${reason}`,
        };
        onLayoutStatusRef.current?.(status);
        return {
          ok: false,
          code: "layout-failed",
          reason: status.reason ?? reason,
          validation: candidateValidation,
          layoutStatus: status,
        };
      }
    },
    [
      checker,
      crossAlign,
      dimensions,
      direction,
      engine,
      mainAlign,
      nodeGap,
      onGraphChangeRef,
      onLayoutStatusRef,
      optionsKey,
      rankGap,
    ],
  );

  const baseHandle = useMemo<StDagBaseHandle>(
    () => ({
      fitView,
      zoomIn,
      zoomOut,
      getViewport,
      getGraph,
      getNodes: getPositionedNodes,
      getNode: (id) => getPositionedNodes().find((node) => node.id === id),
      getEdges: () => graphRef.current.edges,
      getEdge: (id) =>
        graphRef.current.edges.find((edge) => (edge.id ?? `${edge.source}->${edge.target}`) === id),
      selectNode: (id) => {
        const node = graphRef.current.nodes.find((item) => item.id === id);
        if (!node || node.interactive === false) return false;
        handleSelectNode(id);
        return true;
      },
      clearSelection,
      getLayoutStatus: () => layoutRef.current?.result.status ?? null,
      getLayoutSnapshot,
      insertNodeOnEdge: (edgeId, node) => {
        const current = graphRef.current;
        return performEdit(insertNodeOnEdgeEdit(current.nodes, current.edges, edgeId, node));
      },
      insertNodeAfterNode: (nodeId, node) => {
        const current = graphRef.current;
        return performEdit(insertNodeAfterNodeEdit(current.nodes, current.edges, nodeId, node));
      },
      insertNodeBeforeNode: (nodeId, node) => {
        const current = graphRef.current;
        return performEdit(insertNodeBeforeNodeEdit(current.nodes, current.edges, nodeId, node));
      },
      moveNodeToEdge: (nodeId, edgeId) => {
        const current = graphRef.current;
        const node = current.nodes.find((item) => item.id === nodeId);
        if (!node)
          return Promise.resolve({
            ok: false as const,
            code: "node-not-found" as const,
            reason: `找不到节点 "${nodeId}"`,
          });
        const structure =
          collectNodeStructures(current).get(nodeId) ?? createNodeStructureFallback(node);
        const movableOption = movableRef.current;
        const policy = typeof movableOption === "function" ? movableOption : undefined;
        const blocked =
          node.interactive === false ||
          node.type === "junction" ||
          structure.isSource ||
          structure.isTarget ||
          (policy ? !policy(node, structure) : false);
        if (blocked)
          return Promise.resolve({
            ok: false as const,
            code: "unmovable-node" as const,
            reason: `节点 "${nodeId}" 不允许移动`,
          });
        return performEdit(moveNodeToEdgeEdit(current.nodes, current.edges, nodeId, edgeId));
      },
      moveNodeAfterNode: (nodeId, targetNodeId) => {
        const current = graphRef.current;
        const node = current.nodes.find((item) => item.id === nodeId);
        if (!node)
          return Promise.resolve({
            ok: false as const,
            code: "node-not-found" as const,
            reason: `找不到节点 "${nodeId}"`,
          });
        const structure =
          collectNodeStructures(current).get(nodeId) ?? createNodeStructureFallback(node);
        const movableOption = movableRef.current;
        const policy = typeof movableOption === "function" ? movableOption : undefined;
        const blocked =
          node.interactive === false ||
          node.type === "junction" ||
          structure.isSource ||
          structure.isTarget ||
          (policy ? !policy(node, structure) : false);
        if (blocked)
          return Promise.resolve({
            ok: false as const,
            code: "unmovable-node" as const,
            reason: `节点 "${nodeId}" 不允许移动`,
          });
        return performEdit(
          moveNodeAfterNodeEdit(current.nodes, current.edges, nodeId, targetNodeId),
        );
      },
      moveNodeBeforeNode: (nodeId, targetNodeId) => {
        const current = graphRef.current;
        const node = current.nodes.find((item) => item.id === nodeId);
        if (!node)
          return Promise.resolve({
            ok: false as const,
            code: "node-not-found" as const,
            reason: `找不到节点 "${nodeId}"`,
          });
        const structure =
          collectNodeStructures(current).get(nodeId) ?? createNodeStructureFallback(node);
        const movableOption = movableRef.current;
        const policy = typeof movableOption === "function" ? movableOption : undefined;
        const blocked =
          node.interactive === false ||
          node.type === "junction" ||
          structure.isSource ||
          structure.isTarget ||
          (policy ? !policy(node, structure) : false);
        if (blocked)
          return Promise.resolve({
            ok: false as const,
            code: "unmovable-node" as const,
            reason: `节点 "${nodeId}" 不允许移动`,
          });
        return performEdit(
          moveNodeBeforeNodeEdit(current.nodes, current.edges, nodeId, targetNodeId),
        );
      },
      insertParallelBranch: (sourceId, sinkId, node, branchIndex) => {
        const current = graphRef.current;
        const outcome = insertParallelBranchEdit(
          current.nodes,
          current.edges,
          sourceId,
          sinkId,
          node,
        );
        if (!outcome.ok) return performEdit(outcome);
        const built = buildLayoutStructure(
          { nodes: outcome.nodes, edges: outcome.edges },
          layoutRef.current?.result.branchOrder,
        );
        const branchOrder = built.ok
          ? withBranchInserted(built.structure.branchOrder, node.id, branchIndex)
          : layoutRef.current?.result.branchOrder;
        return performEdit(outcome, branchOrder);
      },
      moveNodeToParallelBranch: (nodeId, sourceId, sinkId, branchIndex) => {
        const current = graphRef.current;
        const node = current.nodes.find((item) => item.id === nodeId);
        if (!node)
          return Promise.resolve({
            ok: false as const,
            code: "node-not-found" as const,
            reason: `找不到节点 "${nodeId}"`,
          });
        const structure =
          collectNodeStructures(current).get(nodeId) ?? createNodeStructureFallback(node);
        const movableOption = movableRef.current;
        const policy = typeof movableOption === "function" ? movableOption : undefined;
        const blocked =
          node.interactive === false ||
          node.type === "junction" ||
          structure.isSource ||
          structure.isTarget ||
          (policy ? !policy(node, structure) : false);
        if (blocked)
          return Promise.resolve({
            ok: false as const,
            code: "unmovable-node" as const,
            reason: `节点 "${nodeId}" 不允许移动`,
          });
        const outcome = moveNodeToParallelBranchEdit(
          current.nodes,
          current.edges,
          nodeId,
          sourceId,
          sinkId,
        );
        if (!outcome.ok) return performEdit(outcome);
        const built = buildLayoutStructure(
          { nodes: outcome.nodes, edges: outcome.edges },
          layoutRef.current?.result.branchOrder,
        );
        const branchOrder = built.ok
          ? withBranchInserted(built.structure.branchOrder, nodeId, branchIndex)
          : layoutRef.current?.result.branchOrder;
        return performEdit(outcome, branchOrder);
      },
      insertNodeParallelToNode: (anchorNodeId, node, branchIndex) => {
        const current = graphRef.current;
        const outcome = insertNodeParallelToNodeEdit(
          current.nodes,
          current.edges,
          anchorNodeId,
          node,
        );
        if (!outcome.ok) return performEdit(outcome);
        const built = buildLayoutStructure(
          { nodes: outcome.nodes, edges: outcome.edges },
          layoutRef.current?.result.branchOrder,
        );
        const branchOrder = built.ok
          ? withBranchInserted(built.structure.branchOrder, node.id, branchIndex)
          : layoutRef.current?.result.branchOrder;
        return performEdit(outcome, branchOrder);
      },
      moveNodeToParallelAnchor: (nodeId, anchorNodeId, branchIndex) => {
        const current = graphRef.current;
        const node = current.nodes.find((item) => item.id === nodeId);
        if (!node)
          return Promise.resolve({
            ok: false as const,
            code: "node-not-found" as const,
            reason: `找不到节点 "${nodeId}"`,
          });
        const structure =
          collectNodeStructures(current).get(nodeId) ?? createNodeStructureFallback(node);
        const movableOption = movableRef.current;
        const policy = typeof movableOption === "function" ? movableOption : undefined;
        const blocked =
          node.interactive === false ||
          node.type === "junction" ||
          structure.isSource ||
          structure.isTarget ||
          (policy ? !policy(node, structure) : false);
        if (blocked)
          return Promise.resolve({
            ok: false as const,
            code: "unmovable-node" as const,
            reason: `节点 "${nodeId}" 不允许移动`,
          });
        const outcome = moveNodeToParallelAnchorEdit(
          current.nodes,
          current.edges,
          nodeId,
          anchorNodeId,
        );
        if (!outcome.ok) return performEdit(outcome);
        const built = buildLayoutStructure(
          { nodes: outcome.nodes, edges: outcome.edges },
          layoutRef.current?.result.branchOrder,
        );
        const branchOrder = built.ok
          ? withBranchInserted(built.structure.branchOrder, nodeId, branchIndex)
          : layoutRef.current?.result.branchOrder;
        return performEdit(outcome, branchOrder);
      },
      deleteNodes: async (nodeIds) => {
        if (nodeIds.length === 0) return { ok: true, graph: graphRef.current };
        const current = graphRef.current;
        const deletableOption = deletableRef.current;
        const policy = typeof deletableOption === "function" ? deletableOption : undefined;
        const structures = collectNodeStructures(current);
        for (const id of new Set(nodeIds)) {
          const node = current.nodes.find((item) => item.id === id);
          if (!node) continue;
          const structure = structures.get(id) ?? createNodeStructureFallback(node);
          if (structure.isSource || structure.isTarget) {
            return {
              ok: false,
              code: "undeletable-node",
              reason: `不允许删除 ${structure.isSource ? "source" : "target"} 节点 "${id}"`,
            };
          }
          if (policy && !policy(node, structure)) {
            return {
              ok: false,
              code: "undeletable-node",
              reason: `业务规则不允许删除节点 "${id}"`,
            };
          }
        }
        const result = await performEdit(deleteNodesEdit(current.nodes, current.edges, nodeIds));
        if (
          result.ok &&
          selectedIdRef.current !== null &&
          nodeIds.includes(selectedIdRef.current)
        ) {
          clearSelection();
        }
        return result;
      },
    }),
    [
      clearSelection,
      fitView,
      getGraph,
      getLayoutSnapshot,
      getPositionedNodes,
      getViewport,
      handleSelectNode,
      performEdit,
      zoomIn,
      zoomOut,
    ],
  );

  const handle = useMemo<StDagHandle>(
    () => ({
      ...baseHandle,
      moveNodeToSite: (nodeId, target) => moveNodeToSiteWith(baseHandle, nodeId, target),
      insertNodeAtSite: (target, node) => insertNodeAtSiteWith(baseHandle, target, node),
    }),
    [baseHandle],
  );
  handleRef.current = handle;

  useImperativeHandle(ref, () => handle, [handle]);

  useEffect(() => {
    store.setInstance(handle);
    return () => store.setInstance(null);
  }, [handle, store]);

  useEffect(() => {
    store.update({
      nodes: getPositionedNodes(),
      edges: graph.edges,
      selectedNodeId: selectedId,
      viewport,
      layoutStatus: layout?.result.status ?? layoutError,
      nodesInitialized: dimensionsReady,
    });
  }, [
    dimensions,
    dimensionsReady,
    getPositionedNodes,
    graph,
    layout,
    layoutError,
    selectedId,
    store,
    viewport,
  ]);

  const contextValue: StDagContextValue = {
    uid,
    viewport,
    canvasSize,
    minZoom,
    maxZoom,
    selectedNodeId: selectedId,
    direction,
    setViewport,
    fitView,
    zoomIn,
    zoomOut,
    getViewport,
    getGraph,
    getLayoutSnapshot,
    startNodeMove,
  };

  const rootClassName = className ? `st-dag ${className}` : "st-dag";
  const rootStyle: CSSProperties = { width, height, ...style };
  const movePreviewConfig = movePreview === false ? undefined : movePreview;
  const movePreviewRender = dragState
    ? (dragState.preview ?? movePreviewConfig?.render)
    : undefined;
  const dragNode = dragState ? graph.nodes.find((item) => item.id === dragState.nodeId) : undefined;
  const hasCustomDragPreview =
    dragState !== null && movePreviewRender !== undefined && movePreviewRender !== null;
  const targetMarkerSize =
    resolveMarkerSize(moveSites === false ? undefined : moveSites?.markerSize) ??
    DEFAULT_MARKER_SIZE;
  const configuredDragPreviewSize =
    typeof movePreviewConfig?.size === "number" &&
    Number.isFinite(movePreviewConfig.size) &&
    movePreviewConfig.size > 0
      ? movePreviewConfig.size
      : undefined;
  const resolvedDragPreviewSize = dragState
    ? (configuredDragPreviewSize ?? Math.min(dragState.width, dragState.height, targetMarkerSize))
    : undefined;
  const movePreviewContent =
    dragState && hasCustomDragPreview
      ? typeof movePreviewRender === "function"
        ? dragNode
          ? movePreviewRender({
              node: dragNode,
              width: dragState.width,
              height: dragState.height,
              size: resolvedDragPreviewSize ?? Math.min(dragState.width, dragState.height),
              overTarget: dragState.activeKey !== null,
            })
          : null
        : movePreviewRender
      : null;

  return (
    <StDagContext.Provider value={contextValue}>
      <div
        ref={rootRef}
        id={uid}
        className={rootClassName}
        style={rootStyle}
        data-testid="st-dag"
        data-panning={panning ? "true" : "false"}
        data-moving={dragState ? "true" : "false"}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerEnd}
        onPointerCancel={handlePointerEnd}
        onClick={clearSelection}
      >
        {validation.ok && (
          <>
            <div
              className="st__viewport"
              style={{
                transform: `translate(${viewport.x}px, ${viewport.y}px) scale(${viewport.zoom})`,
              }}
            >
              {certifiedLayout && (
                <EdgeRenderer
                  edges={graph.edges}
                  routes={certifiedLayout.routes}
                  edgeStates={edgeStates}
                  structuralRoutes={certifiedLayout.structuralRoutes}
                />
              )}
              <NodeRenderer
                nodes={graph.nodes}
                positions={certifiedLayout?.positions}
                nodeTypes={nodeTypes}
                selectedId={selectedId}
                onSelect={handleSelectNode}
                onMeasure={handleMeasure}
                deletable={deletable}
                movable={movable}
                moveSource={moveSource}
                structures={nodeStructures}
                onDeleteNode={(id) => handle.deleteNodes([id])}
                onNodeMoveStart={startNodeMove}
              />
              <div className="st__viewport-portal" data-st-viewport-portal />
              {dragState && moveSites !== false && (
                <DropTargetsLayer
                  sites={dragState.sites}
                  mode="move"
                  activeKey={dragState.activeKey}
                  markerSize={moveSites?.markerSize}
                  renderMarker={moveSites?.renderMarker}
                />
              )}
              {dragState && movePreview !== false && (
                <div
                  className="st__move-preview"
                  data-st-move-preview=""
                  data-node-id={dragState.nodeId}
                  data-over-target={dragState.activeKey !== null ? "true" : "false"}
                  style={
                    {
                      left: dragState.point.x,
                      top: dragState.point.y,
                      "--st-move-preview-width": `${dragState.width}px`,
                      "--st-move-preview-height": `${dragState.height}px`,
                      ...(resolvedDragPreviewSize !== undefined
                        ? { "--st-move-preview-size": `${resolvedDragPreviewSize}px` }
                        : {}),
                    } as CSSProperties
                  }
                >
                  <div className="st__move-preview-content">
                    {hasCustomDragPreview ? (
                      movePreviewContent
                    ) : (
                      <div className="st__move-preview-default" />
                    )}
                  </div>
                </div>
              )}
            </div>
            {!certifiedLayout && !layoutError && pending && (
              <div className="st__status" role="status" data-testid="st-pending">
                正在布局…
              </div>
            )}
          </>
        )}
        {children}
        <div className="st__overlay">
          <div className="st__overlay-portal" data-st-overlay-portal />
        </div>
      </div>
    </StDagContext.Provider>
  );
}

/** 公共入口：无外层 Provider 时自动创建内部 Provider，支持 hooks 在 children 中使用。 */
function StDag(props: StDagProps) {
  const store = useContext(StDagStoreContext);
  if (store) return <StDagInner {...props} />;
  return (
    <StDagProvider>
      <StDagInner {...props} />
    </StDagProvider>
  );
}

export default StDag;
