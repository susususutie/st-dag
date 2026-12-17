import { useEffect, useRef, useState } from "react";
import { StDag, type StDagDirection, type StDagHandle, type StDagLayoutStatus } from "st-dag";
import { BASIC_GRAPH, DemoChips, DemoScene } from "./shared.tsx";

const DIRECTIONS: Array<{ value: StDagDirection; label: string }> = [
  { value: "LR", label: "从左到右" },
  { value: "TB", label: "从上到下" },
  { value: "RL", label: "从右到左" },
  { value: "BT", label: "从下到上" },
];

/** 方向：同一个 DAG 在四种主轴方向下重新布局 */
export default function DirectionDemo() {
  const canvasRef = useRef<StDagHandle>(null);
  const [direction, setDirection] = useState<StDagDirection>("LR");
  const [status, setStatus] = useState<StDagLayoutStatus | null>(null);

  useEffect(() => {
    if (status?.certified) canvasRef.current?.fitView();
  }, [direction, status]);

  return (
    <DemoScene
      actions={[
        <DemoChips
          key="direction"
          label="方向"
          value={direction}
          options={DIRECTIONS.map((item) => ({
            value: item.value,
            label: `${item.value} · ${item.label}`,
          }))}
          onChange={setDirection}
        />,
      ]}
    >
      <StDag
        ref={canvasRef}
        defaultNodes={BASIC_GRAPH.nodes}
        defaultEdges={BASIC_GRAPH.edges}
        direction={direction}
        fitView
        style={{ height: "100%" }}
        onLayoutStatus={setStatus}
      />
    </DemoScene>
  );
}
