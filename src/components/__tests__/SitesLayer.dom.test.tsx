import { fireEvent, render, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";
import SitesLayer from "../SitesLayer.tsx";
import type { Site, SitesOptions } from "../../types/canvas.ts";
import type { StDagReactive } from "../../store/types.ts";
import type { LayoutSnapshot } from "../../types/canvas.ts";
import type { Graph } from "../../types/st.ts";
import { filterSitesByNodeId, getInsertionSites } from "../../utils/insertion-sites.ts";
import { stDagLayoutEngine } from "../../utils/layout/default.ts";
import { resolveSitesOptions } from "../../utils/sites.ts";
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
const allSites: Site[] = getInsertionSites(snapshot, { branchSlots: true });

interface LayerConfig {
  sites?: Site[];
  options?: SitesOptions;
  movable?: boolean;
  drag?: Partial<StDagReactive>;
}

function layerElement({
  sites = allSites,
  options = {},
  movable = true,
  drag = {},
}: LayerConfig = {}) {
  const base = makeContextValue({
    getGraph: () => graph,
    getLayoutSnapshot: () => snapshot,
  });
  const resolvedSites = resolveSitesOptions(options, movable);
  return withContext(
    base,
    <SitesLayer />,
    { isMoving: true, nodeGhostId: "a", ...drag },
    {
      sites,
      resolvedSites,
    },
  );
}

function renderLayer(config: LayerConfig = {}) {
  return render(layerElement(config));
}

describe("SitesLayer", () => {
  it("node-move 预设仅移动中启用，叠加按节点过滤并渲染内置标记、辅助线与激活态", async () => {
    const expected = filterSitesByNodeId(allSites, "a", graph);
    const branch = expected.find((site) => site.kind === "branch" && site.previewPath.length > 0);
    const activeKey = expected[0].key;

    const options: SitesOptions = { filter: ["serial", "branch-edge"] };
    const { container } = renderLayer({ options, drag: { nodeGhostActiveKey: activeKey } });
    await waitFor(() =>
      expect(container.querySelectorAll("[data-st-drop-target]")).toHaveLength(expected.length),
    );
    expect(container.querySelector(".st__sites-layer")?.getAttribute("data-mode")).toBe("move");
    expect(container.querySelector(".st__sites-layer")?.getAttribute("style")).toContain(
      "--st-site-size: 24px",
    );

    const active = container.querySelector<HTMLElement>(`[data-st-drop-target="${activeKey}"]`)!;
    expect(active.className).toBe("st__site");
    expect(active.dataset.mode).toBe("move");
    expect(active.dataset.active).toBe("true");
    expect(active.style.left).toBe(`${expected[0].point.x}px`);
    expect(active.style.top).toBe(`${expected[0].point.y}px`);
    expect(active.querySelector(".st__site--default")?.getAttribute("data-active")).toBe("true");

    if (branch && branch.kind === "branch") {
      const branchMarker = container.querySelector<HTMLElement>(
        `[data-st-drop-target="${branch.key}"]`,
      )!;
      expect(branchMarker.dataset.active).toBe("false");
      expect(container.querySelector(".st__site-line polyline")?.getAttribute("points")).toBe(
        branch.previewPath.map((point) => `${point.x},${point.y}`).join(" "),
      );
    }

    const idle = renderLayer({ options, drag: { isMoving: false, nodeGhostId: null } });
    expect(idle.container.querySelector("[data-st-drop-target]")).toBeNull();
  });

  it("node-move 预设不因自定义 filter 跳过按被移动节点过滤", () => {
    const { container } = renderLayer({ options: { filter: () => true } });
    const expected = filterSitesByNodeId(allSites, "a", graph);
    expect(container.querySelectorAll("[data-st-drop-target]")).toHaveLength(expected.length);
  });

  it("enable=true 时非拖拽也渲染，filter 预设与函数生效，onSiteClick 仅新增态触发", () => {
    const onSiteClick = vi.fn<(site: Site) => void>();
    const { container } = renderLayer({
      options: { enable: true, filter: ["branch-edge"], onSiteClick },
      drag: { isMoving: false, nodeGhostId: null },
    });
    const markers = Array.from(container.querySelectorAll<HTMLElement>("[data-st-drop-target]"));
    expect(markers.length).toBeGreaterThan(0);
    expect(markers.every((marker) => marker.dataset.mode === "insert")).toBe(true);
    expect(markers.every((marker) => marker.dataset.active === "false")).toBe(true);
    fireEvent.click(markers[0]);
    expect(onSiteClick).toHaveBeenCalledWith(
      expect.objectContaining({ key: markers[0].dataset.stDropTarget }),
    );

    const filterFn = vi.fn((site: Site) => site.relation.scope === "middle");
    const custom = renderLayer({
      options: { enable: true, filter: filterFn },
      drag: { isMoving: false, nodeGhostId: null },
    });
    const customMarkers = custom.container.querySelectorAll("[data-st-drop-target]");
    expect(customMarkers.length).toBeGreaterThan(0);
    expect(filterFn).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        graph,
        helper: expect.objectContaining({ filterSitesByNodeId: expect.any(Function) }),
      }),
    );
    expect(
      Array.from(customMarkers).every((marker) =>
        marker.getAttribute("data-st-drop-target")?.startsWith("between:"),
      ),
    ).toBe(true);
  });

  it("renderSite 替换内容并只接收 active，外层统一管理定位与激活态", () => {
    const expected = filterSitesByNodeId(allSites, "a", graph);
    const activeKey = expected[0].key;
    const renderSite = vi.fn((target: Site, state: { active: boolean }) => (
      <span data-testid="custom-site" data-active={String(state.active)}>
        {target.key}
      </span>
    ));
    const { container } = renderLayer({
      options: { renderSite },
      drag: { nodeGhostActiveKey: activeKey },
    });
    expect(renderSite).toHaveBeenCalledWith(expected[0], { active: true });
    const wrapper = container.querySelector<HTMLElement>(`[data-st-drop-target="${activeKey}"]`)!;
    expect(wrapper.className).toBe("st__site");
    expect(wrapper.dataset.active).toBe("true");
    expect(wrapper.querySelector('[data-testid="custom-site"]')?.getAttribute("data-active")).toBe(
      "true",
    );
    expect(wrapper.style.left).toBe(`${expected[0].point.x}px`);
    expect(wrapper.style.top).toBe(`${expected[0].point.y}px`);
  });

  it("site/line 样式转换为 CSS 变量，非法值被忽略", () => {
    const { container, rerender } = renderLayer({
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
    });
    const layer = container.querySelector<HTMLElement>(".st__sites-layer")!;
    expect(layer.style.getPropertyValue("--st-site-size")).toBe("24px");
    expect(layer.style.getPropertyValue("--st-site-background")).toBe("#fff7ed");
    expect(layer.style.getPropertyValue("--st-site-color")).toBe("#ea580c");
    expect(layer.style.getPropertyValue("--st-site-background-active")).toBe("#ea580c");
    expect(layer.style.getPropertyValue("--st-site-color-active")).toBe("#fff");

    const preview = container.querySelector<SVGElement>(".st__site-line")!;
    expect(preview.style.getPropertyValue("--st-site-line-stroke")).toBe("#fb923c");
    expect(preview.style.getPropertyValue("--st-site-line-width")).toBe("2px");
    expect(preview.style.getPropertyValue("--st-site-line-dasharray")).toBe("6 4");
    expect(preview.style.getPropertyValue("--st-site-line-width-active")).toBe("3px");

    rerender(
      layerElement({
        options: {
          site: { background: "   ", active: { color: "" } },
          line: { width: -2, dash: "   " },
        },
      }),
    );
    const nextLayer = container.querySelector<HTMLElement>(".st__sites-layer")!;
    expect(nextLayer.style.getPropertyValue("--st-site-background")).toBe("");
    expect(nextLayer.style.getPropertyValue("--st-site-color-active")).toBe("");
    const nextPreview = container.querySelector<SVGElement>(".st__site-line")!;
    expect(nextPreview.style.getPropertyValue("--st-site-line-width")).toBe("");
  });

  it("sites=false 与 enable=false 均不渲染", () => {
    const disabled = renderLayer({ options: { enable: false } });
    expect(disabled.container.querySelector("[data-st-sites]")).toBeNull();
    const off = resolveSitesOptions(false, true);
    expect(off).toBeNull();
  });
});
