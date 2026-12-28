import { render, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";
import DragSitesLayer from "../DragSitesLayer.tsx";
import type { StDagSitesContextValue } from "../../contexts/StDagContext.tsx";
import type { StDagReactive } from "../../store/types.ts";
import type { LayoutSnapshot, Site } from "../../types/canvas.ts";
import type { Graph } from "../../types/st.ts";
import { resolveDropTargetEnabled } from "../../utils/drop-targets.ts";
import { filterSitesByNodeId, getInsertionSites } from "../../utils/insertion-sites.ts";
import { stDagLayoutEngine } from "../../utils/layout/default.ts";
import {
  makeContextValue,
  withContext,
} from "../../additional-components/__tests__/context-fixture.tsx";

const graph: Graph = {
  nodes: [
    { id: "s", type: "source", data: {}, width: 120, height: 40 },
    { id: "a", data: {}, width: 120, height: 40 },
    { id: "b", data: {}, width: 120, height: 40 },
    { id: "c", data: {}, width: 120, height: 40 },
    { id: "t", type: "target", data: {}, width: 120, height: 40 },
  ],
  edges: [
    { source: "s", target: "a" },
    { source: "s", target: "b" },
    { source: "a", target: "c" },
    { source: "b", target: "c" },
    { source: "c", target: "t" },
  ],
};

function makeSnapshot(): LayoutSnapshot {
  const dimensions = new Map(graph.nodes.map((node) => [node.id, { width: 120, height: 40 }]));
  const result = stDagLayoutEngine({
    nodes: graph.nodes,
    edges: graph.edges,
    dimensions,
    options: {
      direction: "LR",
      rankGap: 160,
      nodeGap: 24,
      crossAlign: "center",
      mainAlign: "source",
    },
  });
  if (!result.status.certified) throw new Error(result.status.reason ?? "布局未认证");
  return { graph, positions: result.positions, dimensions, edgeRoutes: result.routes };
}

const snapshot = makeSnapshot();

function makeSites(enabled: Parameters<typeof resolveDropTargetEnabled>[0], size: number): Site[] {
  const { branchSlots, matches } = resolveDropTargetEnabled(enabled);
  return getInsertionSites(snapshot, { size, branchSlots }).filter((site) => matches(site, "move"));
}

interface LayerConfig {
  sites?: Site[];
  dropSites?: StDagSitesContextValue["dropSites"];
  drag?: Partial<StDagReactive>;
}

function layerElement({
  sites = makeSites(["serial", "branch-edge"], 30),
  dropSites = { size: 30 },
  drag = {},
}: LayerConfig = {}) {
  const base = makeContextValue({
    getGraph: () => graph,
    getLayoutSnapshot: () => snapshot,
  });
  return withContext(
    base,
    <DragSitesLayer />,
    { isMoving: true, nodeGhostId: "a", ...drag },
    {
      sites,
      resolvedDropSites: dropSites
        ? {
            size: dropSites.size,
            renderSite: dropSites.renderSite,
            options: dropSites.options,
            branchSlots: false,
            matches: () => true,
          }
        : null,
    },
  );
}

function renderLayer(config: LayerConfig = {}) {
  return render(layerElement(config));
}

describe("DragSitesLayer", () => {
  it("仅移动中渲染：按 Reactive 层的 nodeGhostId 过滤点位，渲染内置标记、分支预览线与激活态", async () => {
    const allSites = makeSites(["serial", "branch-edge"], 30);
    const expected = filterSitesByNodeId(allSites, "a", graph);
    const branch = expected.find((site) => site.kind === "branch" && site.previewPath.length > 0);
    expect(expected.length).toBeGreaterThan(0);
    if (!branch || branch.kind !== "branch") throw new Error("缺少带辅助线的分支点位");
    const activeKey = expected[0].key;

    const { container } = renderLayer({ sites: allSites, drag: { nodeGhostActiveKey: activeKey } });
    await waitFor(() =>
      expect(container.querySelectorAll("[data-st-drop-target]")).toHaveLength(expected.length),
    );

    const layer = container.querySelector<HTMLElement>(".st__drag-sites-layer")!;
    expect(layer.style.getPropertyValue("--st-site-size")).toBe("30px");

    const active = container.querySelector<HTMLElement>(`[data-st-drop-target="${activeKey}"]`)!;
    const activeSite = expected.find((site) => site.key === activeKey)!;
    expect(active.dataset.mode).toBe("move");
    expect(active.dataset.active).toBe("true");
    expect(active.style.left).toBe(`${activeSite.point.x}px`);
    expect(active.style.top).toBe(`${activeSite.point.y}px`);

    const branchMarker = container.querySelector<HTMLElement>(
      `[data-st-drop-target="${branch.key}"]`,
    )!;
    expect(branchMarker.dataset.active).toBe("false");
    expect(
      branchMarker.parentElement?.querySelector(".st__site-line polyline")?.getAttribute("points"),
    ).toBe(branch.previewPath.map((point) => `${point.x},${point.y}`).join(" "));

    const idle = renderLayer({ sites: allSites, drag: { isMoving: false, nodeGhostId: null } });
    expect(idle.container.querySelector("[data-st-drop-target]")).toBeNull();
  });

  it("renderSite 替换整个点位内容，外层统一管理定位与尺寸", async () => {
    const allSites = makeSites(undefined, 32);
    const expected = filterSitesByNodeId(allSites, "a", graph);
    expect(expected.length).toBeGreaterThan(0);
    const activeKey = expected[0].key;
    const renderSite = vi.fn((target: Site, state: { active: boolean; size: number }) => (
      <span data-testid="custom-site" data-active={String(state.active)} data-size={state.size}>
        {target.key}
      </span>
    ));
    const { container } = renderLayer({
      sites: allSites,
      dropSites: { size: 32, renderSite },
      drag: { nodeGhostActiveKey: activeKey },
    });

    await waitFor(() =>
      expect(container.querySelector('[data-testid="custom-site"]')).toBeTruthy(),
    );
    expect(renderSite).toHaveBeenCalledWith(expected[0], { active: true, size: 32 });
    const wrapper = container.querySelector<HTMLElement>(`[data-st-drop-target="${activeKey}"]`)!;
    expect(wrapper.className).toBe("st__drag-site");
    expect(wrapper.style.left).toBe(`${expected[0].point.x}px`);
    expect(wrapper.style.top).toBe(`${expected[0].point.y}px`);
    expect(wrapper.style.getPropertyValue("--st-site-size")).toBe("32px");
    expect(wrapper.dataset.active).toBe("true");
  });

  it("options 转换为 CSS 变量：site 变量在层上、辅助线变量在预览路径上", async () => {
    const allSites = makeSites(["serial", "branch-edge"], 30);
    const { container, rerender } = renderLayer({
      sites: allSites,
      dropSites: {
        size: 30,
        options: {
          site: {
            background: "#fff7ed",
            color: "#ea580c",
            active: { background: "#ea580c", color: "#fff" },
          },
          line: {
            color: "#fb923c",
            width: 2,
            dash: "6 4",
            active: { color: "#ea580c", width: 3, dash: "2 2" },
          },
        },
      },
    });

    await waitFor(() => expect(container.querySelector(".st__drag-sites-layer")).toBeTruthy());
    const layer = container.querySelector<HTMLElement>(".st__drag-sites-layer")!;
    expect(layer.style.getPropertyValue("--st-site-size")).toBe("30px");
    expect(layer.style.getPropertyValue("--st-site-background")).toBe("#fff7ed");
    expect(layer.style.getPropertyValue("--st-site-color")).toBe("#ea580c");
    expect(layer.style.getPropertyValue("--st-site-background-active")).toBe("#ea580c");
    expect(layer.style.getPropertyValue("--st-site-color-active")).toBe("#fff");

    const preview = container.querySelector<SVGElement>(".st__site-line")!;
    expect(preview.style.getPropertyValue("--st-site-line-stroke")).toBe("#fb923c");
    expect(preview.style.getPropertyValue("--st-site-line-width")).toBe("2px");
    expect(preview.style.getPropertyValue("--st-site-line-dasharray")).toBe("6 4");

    rerender(
      layerElement({
        sites: allSites,
        dropSites: {
          size: 24,
          options: {
            site: { background: "   ", active: { color: "" } },
            line: { width: -2, dash: "   " },
          },
        },
      }),
    );
    await waitFor(() => expect(container.querySelector(".st__drag-sites-layer")).toBeTruthy());
    const nextLayer = container.querySelector<HTMLElement>(".st__drag-sites-layer")!;
    expect(nextLayer.style.getPropertyValue("--st-site-background")).toBe("");
    expect(nextLayer.style.getPropertyValue("--st-site-color-active")).toBe("");
    const nextPreview = container.querySelector<SVGElement>(".st__site-line")!;
    expect(nextPreview.style.getPropertyValue("--st-site-line-width")).toBe("");
  });
});
