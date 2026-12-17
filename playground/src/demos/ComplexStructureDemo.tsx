import { useRef } from "react";
import { StDag, type StDagHandle } from "st-dag";
import { COMPLEX_GRAPH, DemoScene } from "./shared.tsx";

/** 复杂串并联结构：nodes/edges 自动构建串并联布局分解，使用唯一的主干/分叉/汇合布局 */
export default function ComplexStructureDemo() {
  const canvasRef = useRef<StDagHandle>(null);

  return (
    <DemoScene
      actions={[
        <button key="fit" type="button" onClick={() => canvasRef.current?.fitView()}>
          适配视口
        </button>,
      ]}
    >
      <StDag
        ref={canvasRef}
        defaultNodes={COMPLEX_GRAPH.nodes}
        defaultEdges={COMPLEX_GRAPH.edges}
        fitView
        style={{ height: "100%" }}
      />
    </DemoScene>
  );
}
