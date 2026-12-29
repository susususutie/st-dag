import type {
  DropSitesOptions,
  EdgeStates,
  FitViewOptions,
  LayoutSnapshot,
  MoveEvent,
  NodeGhostOptions,
  NodeGhostRender,
  NodeTypes,
  PositionedNode,
  Site,
  StartNodeMoveOptions,
  StDagHandle,
  StDagProps,
} from "../types/canvas.ts";
import type { Viewport } from "../types/general.ts";
import type {
  CrossAlign,
  Dimensions,
  LayoutEngine,
  LayoutResult,
  LayoutStatus,
  MainAlign,
} from "../types/layout.ts";
import type {
  Direction,
  Edge,
  Graph,
  MoveSource,
  Node,
  NodeStructure,
  PlanarityChecker,
  Validation,
} from "../types/st.ts";
import type { ResolvedDropSites } from "../utils/drop-targets.ts";

export type NodeMoveStart = (
  nodeId: string,
  event: { clientX: number; clientY: number; pointerId: number; button: number },
  options?: StartNodeMoveOptions,
) => void;

/** 稳定能力与低频配置：回调保持稳定，平移/拖拽/选中变化不会重建 */
export interface StDagCapabilitiesContextValue {
  /** 当前画布根元素 id，供 Portal 定位 */
  uid: string;
  /** 画布实际尺寸（显式 width/height 优先） */
  canvasSize: Dimensions;
  minZoom: number;
  maxZoom: number;
  /** 全局状态中校验后的 fitView 默认参数；未传对象时为 {} */
  fitViewOptions: FitViewOptions;
  /** 画布主方向 */
  direction: Direction;
  /** 替换视口或按旧视口更新；供 MiniMap、图层缩放/平移使用 */
  setViewport: (update: Viewport | ((previous: Viewport) => Viewport)) => void;
  fitView: (options?: FitViewOptions) => void;
  /** 围绕画布中心放大 */
  zoomIn: () => void;
  /** 围绕画布中心缩小 */
  zoomOut: () => void;
  getViewport: () => Viewport;
  getGraph: () => Graph;
  getLayoutSnapshot: () => LayoutSnapshot | null;
  /** 开始节点移动指针拖拽会话；由整节点或抓手在 pointerdown 时调用 */
  startNodeMove: NodeMoveStart;
}

/** 低频点位数据：随认证布局或 dropSites 配置变化 */
export interface StDagSitesContextValue {
  /** 当前认证布局下经 dropSites.enabled 过滤后的全量点位 */
  sites: Site[];
  /** dropSites === false 时为 null */
  dropSites: {
    size: number;
    renderSite?: DropSitesOptions["renderSite"];
    options?: DropSitesOptions["options"];
  } | null;
}

export interface StDagSelectionContextValue {
  /** 当前选中节点 id */
  selectedNodeId: string | null;
}

/** 附加组件可访问的画布实例能力（兼容公开组合形态；内部组件使用四层 hooks） */
export interface StDagContextValue
  extends StDagCapabilitiesContextValue, StDagSelectionContextValue {
  /** 当前视口，随平移/缩放更新（高频 Reactive 层） */
  viewport: Viewport;
  /** 当前认证布局下经 dropSites.enabled 过滤后的全量点位 */
  sites: Site[];
}

/** 供 hooks 读取的已定位节点：position/selected 由画布同步，measured 为 ResizeObserver 实测尺寸 */
export interface StDagSnapshot {
  nodes: PositionedNode[];
  edges: Edge[];
  selectedNodeId: string | null;
  layoutStatus: LayoutStatus | null;
  nodesInitialized: boolean;
}

export interface ActiveLayout {
  graph: Graph;
  dimensions: Map<string, Dimensions>;
  optionsKey: string;
  engine: LayoutEngine;
  result: LayoutResult;
}

/** 静态配置层：创建后基本不变 */
export interface StDagConfig {
  uid: string;
  domNode: HTMLDivElement | null;
}

/** 业务数据层：来自 props 的低频配置与图/布局状态 */
export interface StDagData {
  // props 配置（经默认值归一化）
  minZoom: number;
  maxZoom: number;
  nodeTypes?: NodeTypes;
  edgeStates?: EdgeStates;
  direction: Direction;
  rankGap: number;
  nodeGap: number;
  crossAlign: CrossAlign;
  mainAlign: MainAlign;
  layoutEngine: LayoutEngine;
  planarity: PlanarityChecker;
  width?: number;
  height?: number;
  fitView: boolean | FitViewOptions;
  deletable: boolean | ((node: Node, structure: NodeStructure) => boolean);
  movable: boolean | ((node: Node, structure: NodeStructure) => boolean);
  moveSource: MoveSource;
  dropSites?: false | DropSitesOptions;
  nodeGhost?: false | NodeGhostOptions;
  autoPanOnNodeMove: boolean;
  autoPanSpeed: number;
  onLayoutStatus?: (status: LayoutStatus) => void;
  onSelectionChange?: (nodeId: string | null) => void;
  onGraphChange?: (graph: Graph) => void;
  onMove?: (event: MoveEvent) => void;

  // 图与布局状态
  graph: Graph;
  nodesControlled: boolean;
  edgesControlled: boolean;
  dimensions: ReadonlyMap<string, Dimensions>;
  containerSize: Dimensions;
  layout: ActiveLayout | null;
  layoutError: LayoutStatus | null;
  selectedNodeId: string | null;
  /** 是否已由初始 props 播种；外部裸 Provider 由 StoreUpdater 首次挂载补齐 */
  seeded: boolean;
}

/** 高频交互层：帧级变化只更新这一层 */
export interface StDagReactive {
  viewport: Viewport;
  isPanning: boolean;
  isMoving: boolean;
  nodeGhostId: string | null;
  nodeGhostWidth: number;
  nodeGhostHeight: number;
  nodeGhostX: number;
  nodeGhostY: number;
  nodeGhostOriginWidth: number;
  nodeGhostOriginHeight: number;
  nodeGhostActiveKey: string | null;
  /** 手柄级 render 覆盖；全局 render 由 NodeGhost 组件读取配置 */
  nodeGhostRender?: NodeGhostRender;
  hoveredNodeId: string | null;
  hoveredEdgeId: string | null;
}

export interface StDagState {
  config: StDagConfig;
  data: StDagData;
  reactive: StDagReactive;
}

export interface StDagDataContextValue extends StDagData {
  validation: Validation;
  certifiedLayout: LayoutResult | null;
  canvasSize: Dimensions;
  nodeStructures: ReadonlyMap<string, NodeStructure>;
  resolvedDropSites: ResolvedDropSites | null;
  sites: Site[];
  nodesInitialized: boolean;
  layoutStatus: LayoutStatus | null;
  positionedNodes: PositionedNode[];
  capabilities: StDagCapabilitiesContextValue;
  handle: StDagHandle;
  clearSelection: () => void;
  handleSelectNode: (id: string) => void;
  handleMeasure: (id: string, dimensions: Dimensions) => void;
}

export type StDagAction =
  | { type: "setConfig"; payload: Partial<StDagConfig> }
  | { type: "setData"; payload: Partial<StDagData> }
  | { type: "setReactive"; payload: Partial<StDagReactive> }
  | { type: "hydrate"; payload: { props: StDagProps; uid: string } }
  | { type: "reset" };
