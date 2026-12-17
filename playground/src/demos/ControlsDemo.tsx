import { useState } from "react";
import {
  Background,
  ControlButton,
  Controls,
  StDag,
  OverlayPortal,
  useViewport,
  type StDagPanelPosition,
} from "st-dag";
import { BASIC_GRAPH, DemoCheckbox, DemoRange, DemoScene, DemoSelect } from "./shared.tsx";

const POSITIONS: StDagPanelPosition[] = [
  "top-left",
  "top-right",
  "bottom-left",
  "bottom-right",
  "none",
];

/** Controls：缩放/适配按钮组 */
export default function ControlsDemo() {
  const [position, setPosition] = useState<StDagPanelPosition>("bottom-left");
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
          onChange={(v) => setPosition(v as StDagPanelPosition)}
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
        <Background variant="dots" />
        <Controls
          position={position}
          showZoom={showZoom}
          zoomStep={zoomStep}
          showFitView={showFitView}
          orientation={orientation}
        >
          <ControlButton title="自定义按钮" onClick={() => {}}>
            <svg viewBox="0 0 16 16" aria-hidden="true" focusable="false">
              <circle cx="8" cy="8" r="2.5" fill="currentColor" />
            </svg>
          </ControlButton>
        </Controls>
        <OverlayPortal>
          <ShowZoom />
        </OverlayPortal>
      </StDag>
    </DemoScene>
  );
}

function ShowZoom() {
  const { zoom } = useViewport();
  return <div className="demo-portal-legend">{zoom}</div>;
}
