import { useRef } from "react";
import { StDag, type StDagHandle } from "st-dag";
import { BASIC_GRAPH, DemoScene } from "./shared.tsx";

const PROP_PADDING = { source: 80, target: 40, start: 24, end: 24 };

/** fitView：prop 对象作为默认参数，实例方法支持四向对象与数字简写 */
export default function FitViewDemo() {
  const canvasRef = useRef<StDagHandle>(null);

  return (
    <DemoScene
      actions={[
        <button key="default" type="button" onClick={() => canvasRef.current?.fitView()}>
          {"fitView()，使用 StDagProps.fitView"}
        </button>,
        <button
          key="number"
          type="button"
          onClick={() => canvasRef.current?.fitView({ padding: 10 })}
        >
          {"fitView({ padding: 10 })"}
        </button>,
        <button
          key="target"
          type="button"
          onClick={() => canvasRef.current?.fitView({ padding: { source: 200 } })}
        >
          {"fitView({ padding: {source: 200} })"}
        </button>,
      ]}
    >
      <StDag
        ref={canvasRef}
        defaultNodes={BASIC_GRAPH.nodes}
        defaultEdges={BASIC_GRAPH.edges}
        fitView={{ padding: PROP_PADDING }}
        style={{ height: "100%" }}
      />
    </DemoScene>
  );
}
