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
    sourceNode("s"),
    statusNode("m1", "processing"),
    statusNode("m2", "warning"),
    targetNode("t"),
  ] satisfies StDagNode[],
  [edge("s", "m1"), edge("s", "m2"), edge("m1", "t"), edge("m2", "t")],
);

/** 自定义节点：nodeTypes 注册 + 节点 data 驱动渲染 */
export default function CustomNodesDemo() {
  return (
    <DemoScene>
      <StDag
        defaultNodes={GRAPH.nodes}
        defaultEdges={GRAPH.edges}
        nodeTypes={STATUS_NODE_TYPES}
        fitView
        style={{ height: "100%" }}
      />
    </DemoScene>
  );
}
