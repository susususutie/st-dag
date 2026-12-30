import type { ComponentType, CSSProperties, ReactNode, Ref } from "react";
import type { Viewport, XYPosition } from "./general.ts";
import type { CrossAlign, Dimensions, LayoutEngine, LayoutStatus, MainAlign } from "./layout.ts";
import type {
  PlanarityChecker,
  Direction,
  Edge,
  Graph,
  Node,
  MoveSource,
  NodeStructure,
  Validation,
} from "./st.ts";

/** 自定义节点组件收到的 props */
export interface NodeProps<T = Record<string, unknown>> {
  id: string;
  type?: string;
  data: T;
  selected: boolean;
  /** 画布开启删除且当前节点允许删除时为 true；内置节点据此显示删除按钮 */
  deletable: boolean;
  /** 画布开启移动且当前节点允许移动时为 true；自定义节点据此启用拖拽 */
  movable: boolean;
  /** 当前节点解析后的拖拽源；"handle" 时由自定义节点渲染 NodeDragHandle */
  moveSource: MoveSource;
  /** 当前节点在图结构中的位置信息，供业务判断删除/移动权限等策略 */
  structure: NodeStructure;
  /** 删除当前节点（经 onBeforeDelete 决策后原子删除）；失败时返回原因 */
  deleteNode: () => Promise<EditResult>;
}

export type NodeTypes = Record<string, ComponentType<NodeProps<any>>>;

/** 逻辑边 id -> 状态名（success/error/warning/processing/primary 或自定义） */
export type EdgeStates = Record<string, string>;

/** 供 hooks 读取的已定位节点：position/selected 由画布同步，measured 为 ResizeObserver 实测尺寸 */
export interface PositionedNode extends Node {
  position: XYPosition;
  selected: boolean;
  measured?: Dimensions;
}

/** 附加组件的停靠位置；none 表示交由外部容器定位 */
export type PanelPosition = "top-left" | "top-right" | "bottom-left" | "bottom-right" | "none";

/** 当前认证布局的只读快照，供 MiniMap、边锚定浮层等读取 */
export interface LayoutSnapshot {
  graph: Graph;
  positions: ReadonlyMap<string, XYPosition>;
  dimensions: ReadonlyMap<string, Dimensions>;
  /** 逻辑边 id -> 正交路由折点 */
  edgeRoutes: ReadonlyMap<string, XYPosition[]>;
}

/**
 * 画布四向留白（流向语义）：
 * - source/target：主轴上游/下游侧，随 direction 翻转
 * - start/end：交叉轴起始/末尾侧，横向图为上/下，纵向图为左/右，不随 direction 翻转
 * 未提供的方向沿用默认 32，显式传 0 才清零。
 */
export interface Padding {
  source?: number;
  target?: number;
  start?: number;
  end?: number;
}

export interface FitViewOptions {
  /** 四向留白；传数字表示四向使用同一值 */
  padding?: Padding | number;
  /**
   * 拟合缩放下限，只在 fitView 时约束计算结果，与全局 minZoom 取交集，默认沿用全局下限。
   * 注意：下限高于自然拟合缩放时会被迫放大，内容溢出、无法保证全览；主轴溢出时优先对齐 source 侧，交叉轴居中。
   * 需要保证全览时不要调高该值，并确保全局 minZoom 足够小。
   */
  minZoom?: number;
  /**
   * 拟合缩放上限，只在 fitView 时约束计算结果，与全局 maxZoom 取交集，默认沿用全局上限。
   * 上限低于自然拟合缩放时只会把内容缩得更小，仍完整可见，可能增加周围留白。
   */
  maxZoom?: number;
}

export type PresetFilter = "serial" | "branch-edge" | "branch-middle";

export type SitesEnable = boolean | "node-move";

export interface SitesFilterContext {
  graph: Graph;
  helper: {
    /** 按被移动节点过滤合法移动落点 */
    filterSitesByNodeId: (sites: Site[], nodeId: string) => Site[];
  };
}

export type SitesFilter =
  | PresetFilter
  | PresetFilter[]
  | ((site: Site, context: SitesFilterContext) => boolean);

export interface SiteOptions {
  /** 是否生成并行分支新增槽位；默认 false */
  branchSlots?: boolean;
}

export type DropEndpoint =
  | string
  | { type: "group"; index: number }
  | { type: "port"; direction: "in" | "out" };

/** 主轴落点：落在某条主轴关系前/后（节点/组/组内分支边界、或扇入扇出公共干线） */
export interface MainDropSite {
  /** 内部唯一 key（结构序号生成），仅内部使用 */
  key: string;
  kind: "main";
  endpoints: { from: DropEndpoint; to: DropEndpoint };
  relation: {
    edgeIds: string[];
    scope: "edge" | "port";
    /** 隐藏 junction 合并端口时记录节点 id，供事务映射 */
    anchorNodeId?: string;
  };
  point: XYPosition;
}

/** 并行分支落点：在并行组/串行节点两侧或分支之间新增分支 */
export interface BranchDropSite {
  /** 内部唯一 key（结构序号生成），仅内部使用 */
  key: string;
  kind: "branch";
  endpoints: { from: string; to: string };
  /** 所属主轴段序号 */
  mainIndex: number;
  /** 相邻分支序号；边界侧另一端为 null */
  between: [number | null, number | null];
  relation: {
    scope: "start" | "middle" | "end" | "branch-inner";
    /** 串行节点并行化时的锚点节点 */
    anchorNodeId?: string;
    /** 分支内落点影响的逻辑边 */
    edgeIds?: string[];
  };
  point: XYPosition;
  previewPath: XYPosition[];
}

/** 可拖入/移动节点的位置（全量点位，移动场景只做过滤） */
export type Site = MainDropSite | BranchDropSite;

export interface SitesInput {
  graph: Graph;
  edgeRoutes: ReadonlyMap<string, XYPosition[]>;
}

/** 点位自定义渲染状态 */
export interface SiteRenderState {
  /** 当前点位是否处于激活态 */
  active: boolean;
}

/** 内置 + 点位标记样式（颜色同时作用于边框与图标）；renderSite 自定义内容自行实现样式 */
export interface BuildInSiteRendererStyle {
  /** 默认态背景色 */
  background?: string;
  /** 默认态边框与图标颜色 */
  color?: string;
  /** 指针命中高亮时的覆盖样式 */
  active?: {
    /** 激活态背景色 */
    background?: string;
    /** 激活态图标颜色 */
    color?: string;
  };
}

export interface DropSiteLineActiveStyle {
  /** 激活态线颜色 */
  color?: string;
  /** 激活态线宽（像素） */
  width?: number;
  /** 激活态虚线样式（CSS stroke-dasharray）；"none" 表示实线 */
  dash?: string;
}

export interface DropSiteLineStyle {
  /** 默认态线颜色；缺省取点位颜色 */
  color?: string;
  /** 默认态线宽（像素） */
  width?: number;
  /** 默认态虚线样式（CSS stroke-dasharray）；"none" 表示实线 */
  dash?: string;
  /** 点位激活时的覆盖样式 */
  active?: DropSiteLineActiveStyle;
}

export interface SitesOptions {
  /** 是否启用/渲染点位；movable 开启时缺省为 "node-move"，否则缺省不启用 */
  enable?: SitesEnable;
  /** 点位过滤；movable 开启时缺省为 ["serial"]；node-move 预设始终叠加按被移动节点过滤 */
  filter?: SitesFilter;
  /** 自定义渲染整个点位内容；外层定位与激活态由点位层统一管理，内容自行决定尺寸 */
  renderSite?: (site: Site, state: SiteRenderState) => ReactNode;
  /** 内置 + 点位标记样式（renderSite 自定义内容自行实现样式） */
  site?: BuildInSiteRendererStyle;
  /** 并行分支辅助线样式 */
  line?: DropSiteLineStyle;
  /** 新增模式点位点击回调 */
  onSiteClick?: (site: Site) => void;
}

export interface ResolvedSites {
  enable: SitesEnable;
  branchSlots: boolean;
  matches: (site: Site, context: SitesFilterContext) => boolean;
  renderSite?: SitesOptions["renderSite"];
  site?: BuildInSiteRendererStyle;
  line?: DropSiteLineStyle;
  onSiteClick?: SitesOptions["onSiteClick"];
}

/** 内置节点移动落点提交后的事件；调用方自定义 insert 流程由业务自行处理结果 */
export interface MoveEvent {
  nodeId: string;
  site: Site;
  result: EditResult;
}

export interface NodeGhostRenderProps {
  /** 被拖拽节点；调试强制显示且未指定节点时为 null */
  node: Node | null;
  /** 解析后的幽灵最终尺寸（图坐标像素）：nodeGhost.size，缺省或非法值回退 24 */
  size: number;
  /** 解析后的幽灵图坐标宽高 */
  width: number;
  height: number;
  /** 幽灵中心图坐标（随画布缩放） */
  left: number;
  top: number;
  /** 当前指针是否命中可落点 */
  overTarget: boolean;
}

/** 幽灵内容：静态 ReactNode，或按节点信息渲染的回调；自定义 DOM 自行定位 */
export type NodeGhostRender = ReactNode | ((info: NodeGhostRenderProps) => ReactNode);

export interface NodeGhostOptions {
  /** 全局幽灵最终尺寸（图坐标像素，随画布缩放）；默认 24，与点位和节点尺寸无关 */
  size?: number;
  /** 自定义幽灵内容；未提供时为节点轮廓收成圆形的默认元素 */
  render?: NodeGhostRender;
  /** 调试覆盖：传了优先于拖拽交互状态，便于强制显示/定位 */
  isMoving?: boolean;
  nodeGhostId?: string | null;
  nodeGhostWidth?: number;
  nodeGhostHeight?: number;
  nodeGhostX?: number;
  nodeGhostY?: number;
}

export interface StartNodeMoveOptions {
  /** 本次拖拽的手柄级幽灵覆盖；优先级高于 StDag.nodeGhost.render */
  nodeGhost?: NodeGhostRender;
  onActivate?: () => void;
}

/**
 * 画布公开 props。
 *
 * 受控模式：传入 nodes/edges（及 onGraphChange），defaultNodes/defaultEdges 不生效。
 * 非受控模式：传入 defaultNodes/defaultEdges，仅初始化时读取；nodes/edges 不生效。
 */
export interface StDagProps {
  /** 受控节点（受控模式） */
  nodes?: Node[];
  /** 受控边（受控模式） */
  edges?: Edge[];
  /** 非受控初始节点（非受控模式） */
  defaultNodes?: Node[];
  /** 非受控初始边（非受控模式） */
  defaultEdges?: Edge[];
  nodeTypes?: NodeTypes;
  /** 逻辑边 id -> 状态名；通过 data-edge-state 暴露给 CSS */
  edgeStates?: EdgeStates;
  direction?: Direction;
  /** 主轴相邻层的最小间距 */
  rankGap?: number;
  /** 节点框之间的最小间距 */
  nodeGap?: number;
  /** 交叉轴（主干）对齐；默认 center */
  crossAlign?: CrossAlign;
  /** 主轴（并行分支落位）对齐；默认 source */
  mainAlign?: MainAlign;
  /** 默认使用内置 stDAG 正交布局引擎 */
  layoutEngine?: LayoutEngine;
  /** 默认使用内置平面性检查器 */
  planarity?: PlanarityChecker;
  /** 画布宽度；未提供时由 ResizeObserver 测量容器 */
  width?: number;
  /** 画布高度；未提供时由 ResizeObserver 测量容器 */
  height?: number;
  /** 最小缩放；默认 0.5 */
  minZoom?: number;
  /** 最大缩放；默认 2 */
  maxZoom?: number;
  /** 首次拿到认证布局后自动 fitView；对象形式同时作为 fitView() 的默认参数 */
  fitView?: boolean | FitViewOptions;

  /** 开启内置节点删除交互；true 使用默认规则，函数按节点/结构单独判定。默认 false */
  deletable?: boolean | ((node: Node, structure: NodeStructure) => boolean);
  /** 删除前解析最终要删除的节点 id 集合；返回空数组取消删除 */
  onBeforeDelete?: OnBeforeDelete;
  /** 删除成功后的业务通知（仅成功且实际删除时触发） */
  onDelete?: (event: DeleteEvent) => void;

  // 节点拖拽移动相关
  /** 开启节点移动交互；true 使用默认规则，函数按节点/结构单独判定。默认 false */
  movable?: boolean | ((node: Node, structure: NodeStructure) => boolean);
  /** movable 开启时的拖拽入口：node 为整节点拖拽（默认），handle 为仅抓手拖拽 */
  moveSource?: MoveSource;
  /** 内置点位：false 关闭；movable 开启时缺省启用 node-move 预设（serial、按被移动节点过滤） */
  sites?: false | SitesOptions;
  /** 节点幽灵：false 关闭；默认为节点轮廓收成圆形的默认元素，可配置全局尺寸与自定义渲染 */
  nodeGhost?: false | NodeGhostOptions;
  /** 节点拖动靠近画布边缘时自动平移视口；默认 true */
  autoPanOnNodeMove?: boolean;
  /** 自动平移最大速度（屏幕像素/秒）；默认 900，非法值回退默认；关闭请用 autoPanOnNodeMove */
  autoPanSpeed?: number;
  /** 内置移动落点提交事务后回调（含节点、点位与编辑结果） */
  onMove?: (event: MoveEvent) => void;

  /** 附加组件（Background/Controls/MiniMap/NodeToolbar 等），以子节点形式渲染 */
  children?: ReactNode;
  /** 根节点 id；未传入时自动生成 stdag- 前缀 id */
  id?: string;
  style?: CSSProperties;
  className?: string;
  onLayoutStatus?: (status: LayoutStatus) => void;
  onSelectionChange?: (nodeId: string | null) => void;
  onGraphChange?: (graph: Graph) => void;
  ref?: Ref<StDagHandle>;
}

export type EditFailureCode =
  | "node-not-found"
  | "edge-not-found"
  | "duplicate-node-id"
  | "self-loop"
  | "duplicate-edge"
  | "not-chain-node"
  | "incident-edge"
  | "no-outgoing-edge"
  | "no-incoming-edge"
  | "undeletable-node"
  | "unmovable-node";

export interface EditSuccess {
  ok: true;
  nodes: Node[];
  edges: Edge[];
}

export interface EditFailure {
  ok: false;
  code: EditFailureCode;
  message: string;
}

/** 纯编辑函数的结果；不执行布局 */
export type EditOutcome = EditSuccess | EditFailure;

export type EditResultCode =
  | EditFailureCode
  | "planarity-unavailable"
  | "invalid-graph"
  | "layout-failed"
  | "graph-changed"
  | "delete-before-failed";

/** 画布编辑事务结果；失败时原图保持不变 */
export type EditResult =
  | { ok: true; graph: Graph }
  | {
      ok: false;
      code: EditResultCode;
      reason: string;
      validation?: Validation;
      layoutStatus?: LayoutStatus;
    };

/** 删除前决策上下文：提供本次请求节点与当前完整图 */
export interface BeforeDeleteParams {
  /** 本次直接请求删除的节点 id（已去重） */
  nodeIds: readonly string[];
  /** 当前完整图数据：包含所有节点（含 node.data）与边 */
  graph: Graph;
  /** 当前图全部节点的结构信息 */
  nodeStructures: ReadonlyMap<string, NodeStructure>;
}

/** 返回最终要删除的节点 id 集合；返回空数组取消删除 */
export type OnBeforeDelete = (
  params: BeforeDeleteParams,
) => readonly string[] | Promise<readonly string[]>;

/** 删除成功后的通知事件：被删除的节点与实际移除的边 */
export interface DeleteEvent {
  nodes: Node[];
  edges: Edge[];
}

export interface StDagHandle {
  fitView: (options?: FitViewOptions) => void;
  /** 围绕画布中心放大 */
  zoomIn: () => void;
  /** 围绕画布中心缩小 */
  zoomOut: () => void;
  getViewport: () => Viewport;
  getGraph: () => Graph;
  getNodes: () => PositionedNode[];
  getNode: (id: string) => PositionedNode | undefined;
  getEdges: () => Edge[];
  getEdge: (id: string) => Edge | undefined;
  selectNode: (id: string) => boolean;
  clearSelection: () => void;
  getLayoutStatus: () => LayoutStatus | null;
  /** 当前认证布局的 graph、positions、dimensions；未认证时返回 null */
  getLayoutSnapshot: () => LayoutSnapshot | null;
  /** 将节点插入到指定边；候选图校验或布局失败时回滚 */
  insertNodeOnEdge: (edgeId: string, node: Node) => Promise<EditResult>;
  /** 在节点扇出点后插入节点，拆开该节点全部出边；候选图校验或布局失败时回滚 */
  insertNodeAfterNode: (nodeId: string, node: Node) => Promise<EditResult>;
  /** 在节点扇入点前插入节点，拆开该节点全部入边；候选图校验或布局失败时回滚 */
  insertNodeBeforeNode: (nodeId: string, node: Node) => Promise<EditResult>;
  /** 将节点移动到指定边；候选图校验或布局失败时回滚 */
  moveNodeToEdge: (nodeId: string, edgeId: string) => Promise<EditResult>;
  /** 将节点移动到目标节点后方；候选图校验或布局失败时回滚 */
  moveNodeAfterNode: (nodeId: string, targetNodeId: string) => Promise<EditResult>;
  /** 将节点移动到目标节点前方；候选图校验或布局失败时回滚 */
  moveNodeBeforeNode: (nodeId: string, targetNodeId: string) => Promise<EditResult>;
  /** 在并行组中新增分支节点；branchIndex 为分支槽位序号 */
  insertParallelBranch: (
    sourceId: string,
    sinkId: string,
    node: Node,
    branchIndex: number,
  ) => Promise<EditResult>;
  /** 将节点移动为并行组中的一个分支；候选图校验或布局失败时回滚 */
  moveNodeToParallelBranch: (
    nodeId: string,
    sourceId: string,
    sinkId: string,
    branchIndex: number,
  ) => Promise<EditResult>;
  /** 在锚点节点旁新增并行分支（支持 1入1出/1入多出/多入1出） */
  insertNodeParallelToNode: (
    anchorNodeId: string,
    node: Node,
    branchIndex: number,
  ) => Promise<EditResult>;
  /** 将节点移动为锚点节点旁的并行分支 */
  moveNodeToParallelAnchor: (
    nodeId: string,
    anchorNodeId: string,
    branchIndex: number,
  ) => Promise<EditResult>;
  /** 批量删除节点并重连剩余图；候选图校验或布局失败时整体回滚 */
  deleteNodes: (nodeIds: string[]) => Promise<EditResult>;
  /** 将节点移动到指定落点（移动目标或插入目标均可解析）；失败时回滚 */
  moveNodeToSite: (nodeId: string, site: Site) => Promise<EditResult>;
  /** 在指定落点插入新节点；失败时回滚 */
  insertNodeAtSite: (site: Site, node: Node) => Promise<EditResult>;
}
