import { useState } from "react";
import { MiniMap, StDag, type PanelPosition } from "st-dag";
import { BASIC_GRAPH, DemoCheckbox, DemoRange, DemoScene, DemoSelect } from "./shared.tsx";

const POSITIONS: PanelPosition[] = ["top-left", "top-right", "bottom-left", "bottom-right", "none"];

function hexToRgba(hex: string, opacity: number): string {
  const value = hex.slice(1);
  const r = Number.parseInt(value.slice(0, 2), 16);
  const g = Number.parseInt(value.slice(2, 4), 16);
  const b = Number.parseInt(value.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${opacity / 100})`;
}

/** MiniMap：缩略图视口导航 */
export default function MiniMapDemo() {
  const [position, setPosition] = useState<PanelPosition>("bottom-right");
  const [width, setWidth] = useState(180);
  const [height, setHeight] = useState(120);
  const [padding, setPadding] = useState(8);
  const [maxScale, setMaxScale] = useState(0.08);
  const [pannable, setPannable] = useState(true);
  const [zoomable, setZoomable] = useState(true);
  const [autoShow, setAutoShow] = useState(false);
  const [viewportBorderColor, setViewportBorderColor] = useState("#2563eb");
  const [viewportBackgroundColor, setViewportBackgroundColor] = useState("#2563eb");
  const [viewportBackgroundOpacity, setViewportBackgroundOpacity] = useState(12);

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
        <DemoRange
          key="maxScale"
          label="maxScale"
          min={0.04}
          max={0.3}
          step={0.01}
          value={maxScale}
          onChange={setMaxScale}
        />,
        <DemoCheckbox key="pannable" label="pannable" checked={pannable} onChange={setPannable} />,
        <DemoCheckbox key="zoomable" label="zoomable" checked={zoomable} onChange={setZoomable} />,
        <DemoCheckbox key="autoShow" label="autoShow" checked={autoShow} onChange={setAutoShow} />,
        <label key="viewportBorderColor">
          viewportBorderColor
          <input
            type="color"
            value={viewportBorderColor}
            onChange={(e) => setViewportBorderColor(e.target.value)}
          />
        </label>,
        <label key="viewportBackgroundColor">
          viewportBackgroundColor
          <input
            type="color"
            value={viewportBackgroundColor}
            onChange={(e) => setViewportBackgroundColor(e.target.value)}
          />
        </label>,
        <DemoRange
          key="viewportBackgroundOpacity"
          label="不透明度"
          min={0}
          max={100}
          suffix="%"
          value={viewportBackgroundOpacity}
          onChange={setViewportBackgroundOpacity}
        />,
      ]}
    >
      <StDag
        defaultNodes={BASIC_GRAPH.nodes}
        defaultEdges={BASIC_GRAPH.edges}
        fitView
        style={{ height: "100%" }}
      >
        <MiniMap
          position={position}
          width={width}
          height={height}
          padding={padding}
          maxScale={maxScale}
          pannable={pannable}
          zoomable={zoomable}
          autoShow={autoShow}
          viewportBorderColor={viewportBorderColor}
          viewportBackgroundColor={hexToRgba(viewportBackgroundColor, viewportBackgroundOpacity)}
        />
      </StDag>
    </DemoScene>
  );
}
