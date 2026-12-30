import { describe, expect, it, vi } from "vite-plus/test";
import type { Site, SitesFilterContext } from "../../types/canvas.ts";
import type { Graph } from "../../types/st.ts";
import { getRenderedSites, resolveSitesOptions } from "../sites.ts";

const SCOPES: Array<Site["relation"]["scope"]> = [
  "edge",
  "port",
  "branch-inner",
  "start",
  "middle",
  "end",
];

function makeSite(scope: Site["relation"]["scope"], from = "s", to = "t"): Site {
  const base = { key: scope, endpoints: { from, to }, point: { x: 0, y: 0 } };
  if (scope === "edge" || scope === "port") {
    return { ...base, kind: "main", relation: { edgeIds: [], scope } };
  }
  return {
    ...base,
    kind: "branch",
    mainIndex: 0,
    between: [0, 0],
    relation: { scope },
    previewPath: [],
  };
}

const graph: Graph = {
  nodes: ["s", "a", "b", "t"].map((id) => ({ id, data: {}, width: 80, height: 40 })),
  edges: [
    { source: "s", target: "a" },
    { source: "a", target: "b" },
    { source: "b", target: "t" },
  ],
};

const context = {
  graph,
  helper: { filterSitesByNodeId: (_sites: Site[], _nodeId: string) => [] },
};

describe("resolveSitesOptions", () => {
  it("仅在 movable 开启时补 enable/filter 默认值", () => {
    expect(resolveSitesOptions(undefined, false)).toBeNull();
    const defaulted = resolveSitesOptions(undefined, true)!;
    expect(defaulted.enable).toBe("node-move");
    expect(defaulted.branchSlots).toBe(false);
    expect(SCOPES.filter((scope) => defaulted.matches(makeSite(scope), context))).toEqual([
      "edge",
      "port",
      "branch-inner",
    ]);

    const empty = resolveSitesOptions({}, true)!;
    expect(empty.enable).toBe("node-move");
    expect(empty.matches(makeSite("edge"), context)).toBe(true);
    expect(empty.matches(makeSite("middle"), context)).toBe(false);

    const manual = resolveSitesOptions({ enable: true }, false)!;
    expect(manual.enable).toBe(true);
    expect(manual.branchSlots).toBe(true);
    expect(SCOPES.every((scope) => manual.matches(makeSite(scope), context))).toBe(true);

    const disabled = resolveSitesOptions({}, false)!;
    expect(disabled.enable).toBe(false);
  });

  it("sites=false 关闭，enable=false 等同关闭", () => {
    expect(resolveSitesOptions(false, true)).toBeNull();
    expect(resolveSitesOptions({ enable: false }, true)?.enable).toBe(false);
  });

  it("filter 支持 preset、数组与函数，函数拿 graph 与 helper 上下文", () => {
    const edgeOnly = resolveSitesOptions({ filter: "branch-edge" }, true)!;
    expect(edgeOnly.branchSlots).toBe(true);
    expect(SCOPES.filter((scope) => edgeOnly.matches(makeSite(scope), context))).toEqual([
      "start",
      "end",
    ]);

    const middle = resolveSitesOptions({ filter: ["branch-middle"] }, true)!;
    expect(SCOPES.filter((scope) => middle.matches(makeSite(scope), context))).toEqual(["middle"]);

    const fn = vi.fn((site: Site, ctx: SitesFilterContext) => {
      expect(ctx.graph).toBe(graph);
      expect(typeof ctx.helper.filterSitesByNodeId).toBe("function");
      return site.relation.scope === "edge";
    });
    const resolved = resolveSitesOptions({ filter: fn }, true)!;
    expect(resolved.branchSlots).toBe(true);
    expect(resolved.matches(makeSite("edge"), context)).toBe(true);
    expect(fn).toHaveBeenCalled();
  });
});

describe("getRenderedSites", () => {
  const sites = [
    makeSite("edge", "a", "b"),
    makeSite("edge", "s", "t"),
    makeSite("middle", "s", "t"),
  ];

  it("node-move 预设仅移动中启用并叠加按节点过滤，不受 filter 豁免", () => {
    const config = resolveSitesOptions({ filter: () => true }, true)!;
    expect(getRenderedSites(sites, config, graph, { isMoving: false, nodeGhostId: "a" })).toEqual(
      [],
    );
    expect(getRenderedSites(sites, config, graph, { isMoving: true, nodeGhostId: null })).toEqual(
      [],
    );
    const rendered = getRenderedSites(sites, config, graph, {
      isMoving: true,
      nodeGhostId: "a",
    });
    expect(rendered.map((site) => site.key)).toEqual(["edge", "middle"]);
  });

  it("enable=true 直接按 filter 渲染，不叠加节点过滤", () => {
    const config = resolveSitesOptions({ enable: true, filter: ["branch-middle"] }, true)!;
    expect(getRenderedSites(sites, config, graph, { isMoving: false, nodeGhostId: null })).toEqual([
      sites[2],
    ]);
  });

  it("enable=false 或配置为空不渲染", () => {
    expect(
      getRenderedSites(sites, resolveSitesOptions({ enable: false }, true), graph, {
        isMoving: false,
        nodeGhostId: null,
      }),
    ).toEqual([]);
    expect(getRenderedSites(sites, null, graph, { isMoving: false, nodeGhostId: null })).toEqual(
      [],
    );
  });
});
