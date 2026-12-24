import { StDag } from "st-dag";
import { BASIC_GRAPH, DemoScene } from "./shared.tsx";

/** 基础拖拽移动：拖动节点到目标位置后重排 */
export default function DragMoveBasicDemo() {
  return (
    <DemoScene>
      <StDag
        defaultNodes={BASIC_GRAPH.nodes}
        defaultEdges={BASIC_GRAPH.edges}
        movable
        fitView
        autoPanSpeed={1500}
      />
    </DemoScene>
  );
}
