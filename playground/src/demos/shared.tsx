import type { ReactNode } from "react";
import { Handle } from "st-dag";
import type { StDagEdge, StDagGraph, StDagNode, StDagNodeProps, StDagNodeTypes } from "st-dag";

type StatusColor = "primary" | "success" | "error" | "warning" | "processing" | "default";

const STATUS_COLORS: Record<StatusColor, string> = {
  primary: "#1677ff",
  success: "#52c41a",
  error: "#ff4d4f",
  warning: "#faad14",
  processing: "#1677ff",
  default: "#bfbfbf",
};

/** 状态节点：所有 demo 共用的自定义节点实现 */
export function StatusNode({ id, data }: StDagNodeProps) {
  const label = typeof data.label === "string" ? data.label : id;
  const status = typeof data.status === "string" ? data.status : "default";
  const desc = typeof data.desc === "string" ? data.desc : null;
  const color = STATUS_COLORS[status as StatusColor] ?? STATUS_COLORS.default;

  return (
    <>
      <Handle type="target" />
      <div className="title">
        <span className="dot" style={{ backgroundColor: color }} />
        <span className="label">{label}</span>
      </div>
      {desc && <div className="desc">{desc}</div>}
      <Handle type="source" />
    </>
  );
}

export const STATUS_NODE_TYPES: StDagNodeTypes = {
  status: StatusNode,
};

export function statusNode(id: string, label: string, status: StatusColor = "default"): StDagNode {
  return { id, type: "status", data: { status: status, label } };
}

export function defaultNode(id: string, label: string, width?: number, height?: number): StDagNode {
  return { id, type: "default", data: { label }, width, height };
}

export function sourceNode(id: string, label: string): StDagNode {
  return { id, type: "source", data: { label } };
}

export function targetNode(id: string, label: string): StDagNode {
  return { id, type: "target", data: { label } };
}

export function edge(source: string, target: string): StDagEdge {
  return { source, target };
}

export function graph(nodes: StDagNode[], edges: StDagEdge[]): StDagGraph {
  return { nodes, edges };
}

export interface ToolbarProps {
  children: ReactNode;
}

export function Toolbar({ children }: ToolbarProps) {
  return <div className="demo-toolbar">{children}</div>;
}

export function Hint({ children }: { children: ReactNode }) {
  return <p className="demo-hint">{children}</p>;
}

/** 基础 DAG：单源单汇 + 二路分叉/汇合 */
export const BASIC_GRAPH = graph(
  [
    sourceNode("s", "开始"),
    defaultNode("a", "审批 A"),
    defaultNode("b", "审批 B"),
    defaultNode("c", "汇合"),
    targetNode("t", "结束"),
  ],
  [edge("s", "a"), edge("s", "b"), edge("a", "c"), edge("b", "c"), edge("c", "t")],
);

/** 画布层示例用的 DAG：显式尺寸，便于图坐标示例精确计算分组框 */
export const PORTAL_GRAPH = graph(
  [
    { id: "s", type: "source", data: { label: "开始" }, width: 128, height: 40 },
    { id: "a", data: { label: "审批 A" }, width: 128, height: 40 },
    { id: "b", data: { label: "审批 B" }, width: 128, height: 40 },
    { id: "c", data: { label: "汇合" }, width: 128, height: 40 },
    { id: "t", type: "target", data: { label: "结束" }, width: 128, height: 40 },
  ],
  [edge("s", "a"), edge("s", "b"), edge("a", "c"), edge("b", "c"), edge("c", "t")],
);

/** 链式移动 / 外部插入用的 DAG：两条互不相邻的链 */
export const EDITING_GRAPH = graph(
  [
    sourceNode("s", "开始"),
    defaultNode("a", "可移动节点"),
    defaultNode("b", "后续"),
    defaultNode("x", "旁路节点"),
    targetNode("t", "结束"),
  ],
  [edge("s", "a"), edge("a", "b"), edge("b", "t"), edge("s", "x"), edge("x", "t")],
);

/** 复杂串并联结构：三路并行，其中一路组内串行 */
export const COMPLEX_NODES: StDagNode[] = [
  sourceNode("Start", "开始"),
  defaultNode("A", "准备"),
  defaultNode("B1", "分支 1"),
  defaultNode("B2-1", "分支 2-1"),
  defaultNode("B2-2", "分支 2-2"),
  defaultNode("B3", "分支 3"),
  defaultNode("C", "汇合"),
  targetNode("End", "结束"),
];

export const COMPLEX_GRAPH = graph(COMPLEX_NODES, [
  edge("Start", "A"),
  edge("A", "B1"),
  edge("A", "B2-1"),
  edge("B2-1", "B2-2"),
  edge("A", "B3"),
  edge("B1", "C"),
  edge("B2-2", "C"),
  edge("B3", "C"),
  edge("C", "End"),
]);
