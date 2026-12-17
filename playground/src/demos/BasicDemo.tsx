import { useRef } from "react";
import { StDag, type StDagHandle } from "st-dag";
import { BASIC_GRAPH, DemoScene } from "./shared.tsx";

/** 基础：内置 st-planar 校验 + 内置分层正交布局 */
export default function BasicDemo() {
  const canvasRef = useRef<StDagHandle>(null);

  return (
    <DemoScene
      actions={[
        <button key="1" type="button" onClick={() => canvasRef.current?.fitView()}>
          适配视口
        </button>,
      ]}
    >
      <StDag
        ref={canvasRef}
        fitView
        defaultNodes={BASIC_GRAPH.nodes}
        defaultEdges={BASIC_GRAPH.edges}
      />
    </DemoScene>
  );
}
