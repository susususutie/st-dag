import { useState } from "react";
import { Controls, StDag, type PanelPosition } from "st-dag";
import { BASIC_GRAPH, DemoCheckbox, DemoRange, DemoScene, DemoSelect } from "./shared.tsx";

const POSITIONS: PanelPosition[] = ["top-left", "top-right", "bottom-left", "bottom-right", "none"];

/** Controls：缩放/适配按钮组 */
export default function ControlsDemo() {
  const [position, setPosition] = useState<PanelPosition>("bottom-left");
  const [showZoom, setShowZoom] = useState(true);
  const [zoomStep, setZoomStep] = useState(10);
  const [showFitView, setShowFitView] = useState(true);
  const [orientation, setOrientation] = useState<"horizontal" | "vertical">("vertical");

  return (
    <DemoScene
      actions={[
        <DemoSelect
          key="position"
          label="position"
          value={position}
          onChange={(v) => setPosition(v as PanelPosition)}
        >
          {POSITIONS.map((p) => (
            <option key={p} value={p}>
              {p}
            </option>
          ))}
        </DemoSelect>,
        <DemoCheckbox key="showZoom" label="showZoom" checked={showZoom} onChange={setShowZoom} />,
        <DemoRange
          key="zoomStep"
          label="zoomStep"
          min={5}
          max={50}
          step={5}
          value={zoomStep}
          suffix="%"
          onChange={setZoomStep}
        />,
        <DemoCheckbox
          key="showFitView"
          label="showFitView"
          checked={showFitView}
          onChange={setShowFitView}
        />,
        <DemoSelect
          key="orientation"
          label="orientation"
          value={orientation}
          onChange={(v) => setOrientation(v as "horizontal" | "vertical")}
        >
          <option value="vertical">vertical</option>
          <option value="horizontal">horizontal</option>
        </DemoSelect>,
      ]}
    >
      <StDag
        defaultNodes={BASIC_GRAPH.nodes}
        defaultEdges={BASIC_GRAPH.edges}
        fitView
        style={{ height: "100%" }}
      >
        <Controls
          position={position}
          offsetX={24}
          offsetY={24}
          showZoom={showZoom}
          zoomStep={zoomStep}
          showFitView={showFitView}
          orientation={orientation}
        />
      </StDag>
    </DemoScene>
  );
}
