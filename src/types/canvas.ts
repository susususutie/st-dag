import type { ComponentType, CSSProperties, ReactNode, Ref } from "react";
import type { XYPosition } from "./general.ts";
import type {
  StDagAlign,
  StDagDimensions,
  StDagJustify,
  StDagLayoutEngine,
  StDagLayoutStatus,
} from "./layout.ts";
import type {
  PlanarityChecker,
  StDagDirection,
  StDagEdge,
  StDagGraph,
  StDagNode,
  StDagNodeDragSource,
  StDagNodeStructure,
  StDagValidation,
} from "./st.ts";

/** 自定义节点组件收到的 props */
export interface StDagNodeProps<T = Record<string, unknown>> {
  id: string;
  type?: string;
  data: T;
  selected: boolean;
  /** 画布开启删除且当前节点允许删除时为 true；内置节点据此显示删除按钮 */
  deletable: boolean;
  /** 画布开启移动且当前节点允许移动时为 true；自定义节点据此启用拖拽 */
  movable: boolean;
  /** 当前节点解析后的拖拽源；"handle" 时由自定义节点渲染 NodeDragHandle */
  dragSource: StDagNodeDragSource;
  /** 当前节点在图结构中的位置信息，供业务判断删除/移动权限等策略 */
  structure: StDagNodeStructure;
  /** 删除当前节点，走画布编辑事务；失败时返回原因 */
  deleteNode: () => Promise<StDagEditResult>;
}

export type StDagNodeTypes = Record<string, ComponentType<StDagNodeProps<any>>>;

/** 逻辑边 id -> 状态名（success/error/warning/processing/primary 或自定义） */
export type StDagEdgeStates = Record<string, string>;

export interface StDagViewport {
  x: number;
  y: number;
  zoom: number;
}

/** 供 hooks 读取的已定位节点：position/selected 由画布同步，measured 为 ResizeObserver 实测尺寸 */
export interface StDagPositionedNode extends StDagNode {
  position: XYPosition;
  selected: boolean;
  measured?: StDagDimensions;
}

/** 附加组件的停靠位置；none 表示交由外部容器定位 */
export type StDagPanelPosition = "top-left" | "top-right" | "bottom-left" | "bottom-right" | "none";

/** 当前认证布局的只读快照，供 MiniMap、边锚定浮层等读取 */
export interface StDagLayoutSnapshot {
  graph: StDagGraph;
  positions: ReadonlyMap<string, XYPosition>;
  dimensions: ReadonlyMap<string, StDagDimensions>;
  /** 逻辑边 id -> 正交路由折点 */
  edgeRoutes: ReadonlyMap<string, XYPosition[]>;
}

export interface StDagFitViewOptions {
  padding?: number;
}

export type NodeDropTarget = "serial" | "branch-edge" | "branch-middle";

export interface StDagInsertionSiteOptions {
  /** 目标标记直径（图坐标像素），间距或可用线段不足的目标会被省略；默认 24 */
  markerSize?: number;
  /** 是否生成并行分支新增槽位；默认 false */
  branchSlots?: boolean;
}

export type StDagDropEndpoint =
  | string
  | { type: "group"; index: number }
  | { type: "port"; direction: "in" | "out" };

/** 主轴落点：落在某条主轴关系前/后（节点/组/组内分支边界、或扇入扇出公共干线） */
export interface StDagMainDropSite {
  /** 内部唯一 key（结构序号生成），仅内部使用 */
  key: string;
  kind: "main";
  endpoints: { from: StDagDropEndpoint; to: StDagDropEndpoint };
  relation: {
    edgeIds: string[];
    scope: "edge" | "port";
    /** 隐藏 junction 合并端口时记录节点 id，供事务映射 */
    anchorNodeId?: string;
  };
  point: XYPosition;
}

/** 并行分支落点：在并行组/串行节点两侧或分支之间新增分支 */
export interface StDagBranchDropSite {
  /** 内部唯一 key（结构序号生成），仅内部使用 */
  key: string;
  kind: "branch";
  endpoints: { from: string; to: string };
  /** 所属主轴段序号 */
  mainIndex: number;
  /** 相邻分支序号；边界侧另一端为 null */
  between: [number | null, number | null];
  relation: {
    scope: "cross-start" | "cross-middle" | "cross-end" | "branch-inner";
    /** 串行节点并行化时的锚点节点 */
    anchorNodeId?: string;
    /** 分支内落点影响的逻辑边 */
    edgeIds?: string[];
  };
  point: XYPosition;
  previewPath: XYPosition[];
}

/** 可拖入/移动节点的位置（全量点位，移动场景只做过滤） */
export type StDagInsertionSite = StDagMainDropSite | StDagBranchDropSite;

export interface StDagInsertionSitesInput {
  graph: StDagGraph;
  edgeRoutes: ReadonlyMap<string, XYPosition[]>;
}

/**
 * 画布公开 props。
 *
 * 受控模式：传入 nodes/edges（及 onGraphChange），defaultNodes/defaultEdges 不生效。
 * 非受控模式：传入 defaultNodes/defaultEdges，仅初始化时读取；nodes/edges 不生效。
 */
export interface StDagProps {
  /** 受控节点（受控模式） */
  nodes?: StDagNode[];
  /** 受控边（受控模式） */
  edges?: StDagEdge[];
  /** 非受控初始节点（非受控模式） */
  defaultNodes?: StDagNode[];
  /** 非受控初始边（非受控模式） */
  defaultEdges?: StDagEdge[];
  nodeTypes?: StDagNodeTypes;
  /** 逻辑边 id -> 状态名；通过 data-edge-state 暴露给 CSS */
  edgeStates?: StDagEdgeStates;
  direction?: StDagDirection;
  /** 主轴相邻层的最小间距 */
  rankGap?: number;
  /** 节点框之间的最小间距 */
  nodeGap?: number;
  /** 交叉轴（主干）对齐，类比 flex box 的 align-items；默认 center */
  align?: StDagAlign;
  /** 主轴（并行分支落位）对齐，类比 flex box 的 justify-content；默认 start */
  justify?: StDagJustify;
  /** 缺省使用内置 stDAG 正交布局引擎 */
  layoutEngine?: StDagLayoutEngine;
  /** 缺省使用内置平面性检查器 */
  planarity?: PlanarityChecker;
  /** 画布宽度；缺省时由 ResizeObserver 测量容器 */
  width?: number;
  /** 画布高度；缺省时由 ResizeObserver 测量容器 */
  height?: number;
  minZoom?: number;
  maxZoom?: number;
  /** 首次拿到认证布局后自动 fitView */
  fitView?: boolean;
  /** 开启内置节点删除交互；true 使用默认规则，函数按节点/结构单独判定。默认 false */
  deletable?: boolean | ((node: StDagNode, structure: StDagNodeStructure) => boolean);
  /** 开启节点移动交互；true 使用默认规则，函数按节点/结构单独判定。默认 false */
  movable?: boolean | ((node: StDagNode, structure: StDagNodeStructure) => boolean);
  /** movable 开启时的拖拽入口：node 为整节点拖拽（默认），handle 为仅抓手拖拽 */
  dragSource?: StDagNodeDragSource;
  /** 附加组件（Background/Controls/MiniMap/NodeToolbar 等），以子节点形式渲染 */
  children?: ReactNode;
  /** 根节点 id；未传入时自动生成 stdag- 前缀 id */
  id?: string;
  style?: CSSProperties;
  className?: string;
  onLayoutStatus?: (status: StDagLayoutStatus) => void;
  onSelectionChange?: (nodeId: string | null) => void;
  onGraphChange?: (graph: StDagGraph) => void;
  ref?: Ref<StDagHandle>;
}

export type StDagEditFailureCode =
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

export interface StDagEditSuccess {
  ok: true;
  nodes: StDagNode[];
  edges: StDagEdge[];
}

export interface StDagEditFailure {
  ok: false;
  code: StDagEditFailureCode;
  message: string;
}

/** 纯编辑函数的结果；不执行布局 */
export type StDagEditOutcome = StDagEditSuccess | StDagEditFailure;

export type StDagEditResultCode =
  | StDagEditFailureCode
  | "planarity-unavailable"
  | "invalid-graph"
  | "layout-failed"
  | "graph-changed";

/** 画布编辑事务结果；失败时原图保持不变 */
export type StDagEditResult =
  | { ok: true; graph: StDagGraph }
  | {
      ok: false;
      code: StDagEditResultCode;
      reason: string;
      validation?: StDagValidation;
      layoutStatus?: StDagLayoutStatus;
    };

export interface StDagHandle {
  fitView: (options?: StDagFitViewOptions) => void;
  /** 围绕画布中心放大 */
  zoomIn: () => void;
  /** 围绕画布中心缩小 */
  zoomOut: () => void;
  getViewport: () => StDagViewport;
  getGraph: () => StDagGraph;
  getNodes: () => StDagPositionedNode[];
  getNode: (id: string) => StDagPositionedNode | undefined;
  getEdges: () => StDagEdge[];
  getEdge: (id: string) => StDagEdge | undefined;
  selectNode: (id: string) => boolean;
  clearSelection: () => void;
  getLayoutStatus: () => StDagLayoutStatus | null;
  /** 当前认证布局的 graph、positions、dimensions；未认证时返回 null */
  getLayoutSnapshot: () => StDagLayoutSnapshot | null;
  /** 将节点插入到指定边；候选图校验或布局失败时回滚 */
  insertNodeOnEdge: (edgeId: string, node: StDagNode) => Promise<StDagEditResult>;
  /** 在节点扇出点后插入节点，拆开该节点全部出边；候选图校验或布局失败时回滚 */
  insertNodeAfterNode: (nodeId: string, node: StDagNode) => Promise<StDagEditResult>;
  /** 在节点扇入点前插入节点，拆开该节点全部入边；候选图校验或布局失败时回滚 */
  insertNodeBeforeNode: (nodeId: string, node: StDagNode) => Promise<StDagEditResult>;
  /** 将节点移动到指定边；候选图校验或布局失败时回滚 */
  moveNodeToEdge: (nodeId: string, edgeId: string) => Promise<StDagEditResult>;
  /** 将节点移动到目标节点后方；候选图校验或布局失败时回滚 */
  moveNodeAfterNode: (nodeId: string, targetNodeId: string) => Promise<StDagEditResult>;
  /** 将节点移动到目标节点前方；候选图校验或布局失败时回滚 */
  moveNodeBeforeNode: (nodeId: string, targetNodeId: string) => Promise<StDagEditResult>;
  /** 在并行组中新增分支节点；branchIndex 为分支槽位序号 */
  insertParallelBranch: (
    sourceId: string,
    sinkId: string,
    node: StDagNode,
    branchIndex: number,
  ) => Promise<StDagEditResult>;
  /** 将节点移动为并行组中的一个分支；候选图校验或布局失败时回滚 */
  moveNodeToParallelBranch: (
    nodeId: string,
    sourceId: string,
    sinkId: string,
    branchIndex: number,
  ) => Promise<StDagEditResult>;
  /** 在锚点节点旁新增并行分支（支持 1入1出/1入多出/多入1出） */
  insertNodeParallelToNode: (
    anchorNodeId: string,
    node: StDagNode,
    branchIndex: number,
  ) => Promise<StDagEditResult>;
  /** 将节点移动为锚点节点旁的并行分支 */
  moveNodeToParallelAnchor: (
    nodeId: string,
    anchorNodeId: string,
    branchIndex: number,
  ) => Promise<StDagEditResult>;
  /** 批量删除节点并重连剩余图；候选图校验或布局失败时整体回滚 */
  deleteNodes: (nodeIds: string[]) => Promise<StDagEditResult>;
}
