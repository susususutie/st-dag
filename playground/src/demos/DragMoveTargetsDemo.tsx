import { StDag } from "st-dag";
import { BASIC_GRAPH, DemoScene } from "./shared.tsx";

/** NodeDropTargets：自定义 marker 与辅助线样式 */
export default function DragMoveTargetsDemo() {
  return (
    <DemoScene>
      <div
        style={{
          height: "100%",
          // marker 样式
          ["--st-drop-target-size" as string]: "28px",
          ["--st-drop-target-background" as string]: "#fff7ed",
          ["--st-drop-target-border" as string]: "#ea580c",
          ["--st-drop-target-color" as string]: "#ea580c",
          ["--st-drop-target-active-background" as string]: "#ea580c",
          ["--st-drop-target-active-color" as string]: "#fff",
          // 分支槽辅助线样式
          ["--st-branch-preview-stroke" as string]: "#fb923c",
          ["--st-branch-preview-stroke-active" as string]: "#ea580c",
          ["--st-branch-preview-stroke-width" as string]: "2",
          ["--st-branch-preview-dasharray" as string]: "6 4",
        }}
      >
        <StDag
          defaultNodes={BASIC_GRAPH.nodes}
          defaultEdges={BASIC_GRAPH.edges}
          movable
          fitView
          moveSites={{
            enabled: true,
            renderMarker: (target, { markerProps, active }) => (
              <div {...markerProps}>{active ? "↓" : target.kind === "branch" ? "+" : "●"}</div>
            ),
          }}
        />
      </div>
    </DemoScene>
  );
}
