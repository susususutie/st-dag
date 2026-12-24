import type { StDagNodeProps } from "../../types/canvas.ts";
import NodeDeleteButton from "./NodeDeleteButton.tsx";

/** 未注册节点类型的兜底：显示 data.label，未提供时回退为节点 id */
export default function DefaultNode({ id, data, deletable, deleteNode }: StDagNodeProps) {
  const label = "label" in data ? data.label : undefined;
  const text = typeof label === "string" || typeof label === "number" ? label : id;
  return (
    <>
      {text}
      {deletable && <NodeDeleteButton onDelete={deleteNode} />}
    </>
  );
}
