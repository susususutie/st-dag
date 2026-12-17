import { useState } from "react";
import { StDag, type StDagNode } from "st-dag";
import {
  STATUS_NODE_TYPES,
  DemoScene,
  edge,
  graph,
  sourceNode,
  statusNode,
  targetNode,
} from "./shared.tsx";

const GRAPH = graph(
  [
    sourceNode("s", "采集"),
    statusNode("m1", "处理", "processing"),
    statusNode("m2", "检测", "warning"),
    targetNode("t", "汇总"),
  ] satisfies StDagNode[],
  [edge("s", "m1"), edge("s", "m2"), edge("m1", "t"), edge("m2", "t")],
);

/** 自定义节点：nodeTypes 注册 + 节点 data 驱动渲染 */
export default function CustomNodesDemo() {
  const [selected, setSelected] = useState<string | null>(null);

  return (
    <DemoScene
      actions={[
        <span key="label">自定义 metric + 内置 source/target</span>,
        <span key="selected">当前选中：{selected ?? "无"}</span>,
      ]}
    >
      <StDag
        defaultNodes={GRAPH.nodes}
        defaultEdges={GRAPH.edges}
        nodeTypes={STATUS_NODE_TYPES}
        fitView
        style={{ height: "100%" }}
        onSelectionChange={setSelected}
      />
    </DemoScene>
  );
}
