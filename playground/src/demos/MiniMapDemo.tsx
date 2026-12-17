import { useState } from "react";
import { Background, MiniMap, StDag, type StDagPanelPosition } from "st-dag";
import { BASIC_GRAPH, DemoCheckbox, DemoRange, DemoScene, DemoSelect } from "./shared.tsx";

const POSITIONS: StDagPanelPosition[] = [
  "top-left",
  "top-right",
  "bottom-left",
  "bottom-right",
  "none",
];

/** MiniMap：缩略图视口导航 */
export default function MiniMapDemo() {
  const [position, setPosition] = useState<StDagPanelPosition>("bottom-right");
  const [width, setWidth] = useState(180);
  const [height, setHeight] = useState(120);
  const [padding, setPadding] = useState(8);
  const [pannable, setPannable] = useState(true);
  const [zoomable, setZoomable] = useState(true);
  const [autoShow, setAutoShow] = useState(false);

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
        <DemoRange
          key="width"
          label="width"
          min={100}
          max={320}
          value={width}
          onChange={setWidth}
        />,
        <DemoRange
          key="height"
          label="height"
          min={80}
          max={240}
          value={height}
          onChange={setHeight}
        />,
        <DemoRange
          key="padding"
          label="padding"
          min={0}
          max={24}
          value={padding}
          onChange={setPadding}
        />,
        <DemoCheckbox key="pannable" label="pannable" checked={pannable} onChange={setPannable} />,
        <DemoCheckbox key="zoomable" label="zoomable" checked={zoomable} onChange={setZoomable} />,
        <DemoCheckbox key="autoShow" label="autoShow" checked={autoShow} onChange={setAutoShow} />,
      ]}
    >
      <StDag
        defaultNodes={BASIC_GRAPH.nodes}
        defaultEdges={BASIC_GRAPH.edges}
        fitView
        style={{ height: "100%" }}
      >
        <Background variant="dots" />
        <MiniMap
          position={position}
          width={width}
          height={height}
          padding={padding}
          pannable={pannable}
          zoomable={zoomable}
          autoShow={autoShow}
        />
      </StDag>
    </DemoScene>
  );
}
