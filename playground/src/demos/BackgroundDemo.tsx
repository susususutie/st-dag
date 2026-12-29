import { useState } from "react";
import { Background, StDag } from "st-dag";
import { BASIC_GRAPH, DemoRange, DemoScene, DemoSelect } from "./shared.tsx";

/** Background：点阵/网格背景，随视口平移缩放 */
export default function BackgroundDemo() {
  const [variant, setVariant] = useState<"dots" | "grid">("dots");
  const [gap, setGap] = useState(20);
  const [size, setSize] = useState(1);
  const [color, setColor] = useState("#d4d4d8");
  const [backgroundColor, setBackgroundColor] = useState("#fafafa");

  return (
    <DemoScene
      actions={[
        <DemoSelect
          key="variant"
          label="variant"
          value={variant}
          onChange={(v) => setVariant(v as "dots" | "grid")}
        >
          <option value="dots">dots</option>
          <option value="grid">grid</option>
        </DemoSelect>,
        <DemoRange key="gap" label="gap" min={8} max={48} value={gap} onChange={setGap} />,
        <DemoRange
          key="size"
          label="size"
          min={0.5}
          max={4}
          step={0.5}
          value={size}
          onChange={setSize}
        />,
        <label key="color">
          color
          <input type="color" value={color} onChange={(e) => setColor(e.target.value)} />
        </label>,
        <label key="backgroundColor">
          backgroundColor
          <input
            type="color"
            value={backgroundColor}
            onChange={(e) => setBackgroundColor(e.target.value)}
          />
        </label>,
      ]}
    >
      <StDag
        defaultNodes={BASIC_GRAPH.nodes}
        defaultEdges={BASIC_GRAPH.edges}
        fitView
        style={{ height: "100%" }}
      >
        <Background
          variant={variant}
          gap={gap}
          size={size}
          color={color}
          backgroundColor={backgroundColor}
        />
      </StDag>
    </DemoScene>
  );
}
