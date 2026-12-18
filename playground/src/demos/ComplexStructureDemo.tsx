import { StDag } from "st-dag";
import { COMPLEX_GRAPH, DemoScene } from "./shared.tsx";

/** 复杂串并联结构：nodes/edges 自动构建串并联布局分解，使用唯一的主干/分叉/汇合布局 */
export default function ComplexStructureDemo() {
  return (
    <DemoScene>
      <StDag
        defaultNodes={COMPLEX_GRAPH.nodes}
        defaultEdges={COMPLEX_GRAPH.edges}
        fitView
        style={{ height: "100%" }}
      />
    </DemoScene>
  );
}
