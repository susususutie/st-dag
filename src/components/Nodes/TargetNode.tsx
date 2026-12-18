import type { StDagNodeProps } from "../../types/canvas.ts";
import NodeDeleteButton from "./NodeDeleteButton.tsx";

/** 内置汇节点：仅有 input(target) 端口 */
export default function TargetNode({ id, data, deletable, deleteNode }: StDagNodeProps) {
  const label = "label" in data ? data.label : undefined;
  const text = typeof label === "string" || typeof label === "number" ? label : id;
  return (
    <>
      {text}
      {deletable && <NodeDeleteButton onDelete={deleteNode} />}
    </>
  );
}
