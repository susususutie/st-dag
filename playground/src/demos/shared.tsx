import type { ReactNode, RefObject } from "react";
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
      <div className="title">
        <span className="dot" style={{ backgroundColor: color }} />
        <span className="label">{label}</span>
      </div>
      {desc && <div className="desc">{desc}</div>}
    </>
  );
}

export const STATUS_NODE_TYPES: StDagNodeTypes = {
  status: StatusNode,
};

export function statusNode(id: string, status: StatusColor = "default"): StDagNode {
  return { id, type: "status", data: { status, label: id } };
}

export function defaultNode(id: string, width?: number, height?: number): StDagNode {
  return { id, type: "default", data: { label: id }, width, height };
}

export function sourceNode(id: string): StDagNode {
  return { id, type: "source", data: { label: id } };
}

export function targetNode(id: string): StDagNode {
  return { id, type: "target", data: { label: id } };
}

export function junctionNode(id: string): StDagNode {
  return { id, type: "junction", width: 0, height: 0, interactive: false };
}

export function edge(source: string, target: string): StDagEdge {
  return { source, target };
}

export function graph(nodes: StDagNode[], edges: StDagEdge[]): StDagGraph {
  return { nodes, edges };
}

interface ToolbarProps {
  children: ReactNode;
}

function Toolbar({ children }: ToolbarProps) {
  return <div className="demo-toolbar">{children}</div>;
}

export function DemoCheckbox({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label>
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      {label}
    </label>
  );
}

export function DemoSelect({
  label,
  value,
  onChange,
  children,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  children: ReactNode;
}) {
  return (
    <label>
      {label}
      <select value={value} onChange={(e) => onChange(e.target.value)}>
        {children}
      </select>
    </label>
  );
}

export function DemoRange({
  label,
  value,
  min,
  max,
  step,
  suffix = "",
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  suffix?: string;
  onChange: (value: number) => void;
}) {
  return (
    <label>
      {label}
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
      />
      {value}
      {suffix}
    </label>
  );
}

export function DemoSwitch({
  label,
  checked,
  onChange,
  offLabel,
  onLabel,
}: {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  offLabel: string;
  onLabel: string;
}) {
  return (
    <label>
      {label}
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      {checked ? onLabel : offLabel}
    </label>
  );
}

export function DemoChips<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: ReadonlyArray<{ value: T; label: string }>;
  onChange: (value: T) => void;
}) {
  return (
    <span className="demo-chip-group">
      <span>{label}</span>
      {options.map((item) => (
        <button
          key={item.value}
          type="button"
          aria-pressed={item.value === value}
          onClick={() => onChange(item.value)}
        >
          {item.label}
        </button>
      ))}
    </span>
  );
}

/** 基础 DAG：单源单汇 + 二路分叉/汇合 */
export const BASIC_GRAPH = graph(
  [
    sourceNode("s"),
    defaultNode("a"),
    defaultNode("b"),
    defaultNode("c"),
    defaultNode("d"),
    targetNode("t"),
  ],
  [edge("s", "a"), edge("s", "b"), edge("a", "c"), edge("b", "c"), edge("c", "d"), edge("d", "t")],
);

/** 画布层示例用的 DAG：节点尺寸由内容/测量决定 */
export const PORTAL_GRAPH = graph(
  [sourceNode("s"), defaultNode("a"), defaultNode("b"), defaultNode("c"), targetNode("t")],
  [edge("s", "a"), edge("s", "b"), edge("a", "c"), edge("b", "c"), edge("c", "t")],
);

/** 复杂串并联结构：三路并行，其中一路组内串行 */
export const COMPLEX_NODES: StDagNode[] = [
  sourceNode("Start"),
  defaultNode("A"),
  defaultNode("B-1"),
  defaultNode("B-2"),
  junctionNode("j"),
  defaultNode("C1"),
  defaultNode("C2-1"),
  defaultNode("C2-2"),
  defaultNode("C3"),
  defaultNode("D"),
  defaultNode("E"),
  targetNode("End"),
];

export const COMPLEX_GRAPH = graph(COMPLEX_NODES, [
  edge("Start", "A"),
  edge("A", "B-1"),
  edge("A", "B-2"),
  edge("B-1", "j"),
  edge("B-2", "j"),
  edge("j", "C1"),
  edge("j", "C2-1"),
  edge("j", "C3"),
  edge("C2-1", "C2-2"),
  edge("C1", "D"),
  edge("C2-2", "D"),
  edge("C3", "D"),
  edge("D", "E"),
  edge("E", "End"),
]);

interface DemoSceneProps {
  actions?: ReactNode[];
  children: ReactNode;
  canvasRef?: RefObject<HTMLDivElement | null>;
  /** false 时 children 作为场景主体渲染，用于带侧栏等自定义布局 */
  canvas?: boolean;
}

export function DemoScene({ actions, children, canvasRef, canvas = true }: DemoSceneProps) {
  const items = actions?.filter(Boolean);
  return (
    <div className="demo-scene">
      {items?.length ? <Toolbar>{items}</Toolbar> : null}
      {canvas ? (
        <div className="demo-canvas" ref={canvasRef}>
          {children}
        </div>
      ) : (
        children
      )}
    </div>
  );
}
