import type { XYPosition } from "./general.ts";
import type {
  OrthogonalMetrics,
  OrthogonalPort,
  OrthogonalValidationResult,
  StDagDirection,
  StDagEdge,
  StDagNode,
} from "./st.ts";

export interface StDagDimensions {
  width: number;
  height: number;
}

/** 交叉轴（主干）对齐：start 为上方/左侧，end 为下方/右侧，不随 direction 翻转 */
export type StDagCrossAlign = "start" | "center" | "end";

/**
 * 并行分支顺序提示：按并行组出现顺序的二维数组，
 * 每组内是分支内部节点 id 以 `\0` 连接后的有序列表。
 * 由布局结果 `StDagLayoutResult.branchOrder` 返回，下一次布局原样传回即可保持分支槽位。
 */
export type StDagBranchOrder = ReadonlyArray<ReadonlyArray<string>>;

/** 主轴（并行分支落位）对齐；source/target 对应上游/下游，space-between 只拉伸多节点分支的内部间距 */
export type StDagMainAlign = "source" | "center" | "target" | "space-between";

export interface StDagLayoutOptions {
  direction: StDagDirection;
  rankGap: number;
  nodeGap: number;
  /** 交叉轴（主干）对齐，类比 flexbox 的 align-items；默认 center */
  crossAlign: StDagCrossAlign;
  /** 主轴（并行分支落位）对齐，类比 flexbox 的 justify-content；默认 source */
  mainAlign?: StDagMainAlign;
}

export interface StDagLayoutInput {
  nodes: StDagNode[];
  edges: StDagEdge[];
  dimensions: Map<string, StDagDimensions>;
  options: StDagLayoutOptions;
  /** 上一轮布局的并行分支顺序；传入后分支槽位保持稳定 */
  branchOrder?: StDagBranchOrder;
}

export interface StDagLayoutStatus {
  /** 是否通过最终几何验收；未验证时必须为 false */
  certified: boolean;
  validation?: OrthogonalValidationResult;
  reason?: string;
}

export interface StDagLayoutPorts {
  source: OrthogonalPort;
  target: OrthogonalPort;
}

export interface StDagLayoutResult {
  positions: Map<string, XYPosition>;
  /** 逻辑边 id -> 正交路由折点 */
  routes: Map<string, XYPosition[]>;
  /** 逻辑边 id -> 实际端口；供最终几何验收与自定义渲染使用 */
  ports?: Record<string, StDagLayoutPorts>;
  /** 不属于任何逻辑边的可见结构段（共享分叉/汇合） */
  structuralRoutes?: XYPosition[][];
  metrics?: OrthogonalMetrics;
  /** 本轮解析出的并行分支顺序，下一次布局可原样传回 input.branchOrder */
  branchOrder?: StDagBranchOrder;
  status: StDagLayoutStatus;
}

export type StDagSyncLayoutEngine = (input: StDagLayoutInput) => StDagLayoutResult;

export type StDagLayoutEngine = (
  input: StDagLayoutInput,
) => StDagLayoutResult | Promise<StDagLayoutResult>;
