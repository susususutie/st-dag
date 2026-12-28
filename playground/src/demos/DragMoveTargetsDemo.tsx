import { StDag, type DragSiteRenderState, type Site } from "st-dag";
import { BASIC_GRAPH, DemoScene } from "./shared.tsx";

function CustomSite({
  active,
  site,
  size,
}: {
  active: DragSiteRenderState["active"];
  site: Site;
  size: DragSiteRenderState["size"];
}) {
  return (
    <div
      style={{
        boxSizing: "border-box",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        width: size,
        height: size,
        border: "1px solid #ea580c",
        borderRadius: "50%",
        background: active ? "#ea580c" : "#fff7ed",
        color: active ? "#fff" : "#ea580c",
        boxShadow: "0 1px 4px rgb(234 88 12 / 25%)",
        fontSize: 13,
      }}
    >
      {active ? "↓" : site.kind === "branch" ? "+" : "●"}
    </div>
  );
}

/** dropSites.styles + renderSite：自定义整个点位内容与辅助线样式 */
export default function DragMoveTargetsDemo() {
  return (
    <DemoScene>
      <StDag
        defaultNodes={BASIC_GRAPH.nodes}
        defaultEdges={BASIC_GRAPH.edges}
        movable
        fitView
        dropSites={{
          enabled: true,
          size: 16,
          options: {
            line: {
              color: "#fb923c",
              width: 2,
              dash: "6 4",
              active: { color: "#ea580c" },
            },
          },
          renderSite: (site, { active, size }) => (
            <CustomSite site={site} size={size} active={active} />
          ),
        }}
      />
    </DemoScene>
  );
}
