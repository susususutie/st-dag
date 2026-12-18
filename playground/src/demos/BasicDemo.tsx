import { StDag } from "st-dag";
import { BASIC_GRAPH, DemoScene } from "./shared.tsx";

/** 基础：内置 st-planar 校验 + 内置分层正交布局 */
export default function BasicDemo() {
  return (
    <DemoScene>
      <StDag fitView defaultNodes={BASIC_GRAPH.nodes} defaultEdges={BASIC_GRAPH.edges} />
    </DemoScene>
  );
}
