import { describe, expect, it } from "vite-plus/test";
import type { XYPosition } from "../../types/general.ts";
import type { StDagDirection, StDagEdge, StDagGraph, StDagNode } from "../../types/st.ts";
import { getInsertionSites, getMoveSites } from "../insertion-sites.ts";
import { stDagLayoutEngine } from "../layout/default.ts";

function makeGraph(ids: string[], pairs: Array<[string, string]>): StDagGraph {
  const nodes: StDagNode[] = ids.map((id) => ({ id, data: {}, width: 120, height: 40 }));
  const edges: StDagEdge[] = pairs.map(([source, target]) => ({ source, target }));
  return { nodes, edges };
}

function layoutGraph(
  graph: StDagGraph,
  options: { direction?: StDagDirection; rankGap?: number; nodeGap?: number } = {},
) {
  const dimensions = new Map(graph.nodes.map((node) => [node.id, { width: 120, height: 40 }]));
  const result = stDagLayoutEngine({
    nodes: graph.nodes,
    edges: graph.edges,
    dimensions,
    options: {
      direction: options.direction ?? "LR",
      rankGap: options.rankGap ?? 160,
      nodeGap: options.nodeGap ?? 24,
      crossAlign: "center",
      mainAlign: "source",
    },
  });
  if (!result.status.certified) throw new Error(result.status.reason ?? "布局未认证");
  return result;
}

function edgeIds(sites: ReturnType<typeof getInsertionSites>): string[] {
  return sites.flatMap((site) => {
    if (site.kind === "main" && site.relation.scope === "edge") return site.relation.edgeIds;
    if (site.kind === "branch" && site.relation.scope === "branch-inner") {
      return site.relation.edgeIds ?? [];
    }
    return [];
  });
}

function minPairDistance(points: XYPosition[]): number {
  let minimum = Infinity;
  for (let first = 0; first < points.length; first++) {
    for (let second = first + 1; second < points.length; second++) {
      minimum = Math.min(
        minimum,
        Math.hypot(points[first].x - points[second].x, points[first].y - points[second].y),
      );
    }
  }
  return minimum;
}

const COMPLEX_GRAPH = makeGraph(
  ["Start", "A", "B1", "B2-1", "B2-2", "B3", "C", "End"],
  [
    ["Start", "A"],
    ["A", "B1"],
    ["A", "B2-1"],
    ["B2-1", "B2-2"],
    ["A", "B3"],
    ["B1", "C"],
    ["B2-2", "C"],
    ["B3", "C"],
    ["C", "End"],
  ],
);

const BASIC_GRAPH = makeGraph(
  ["s", "a", "b", "c", "t"],
  [
    ["s", "a"],
    ["s", "b"],
    ["a", "c"],
    ["b", "c"],
    ["c", "t"],
  ],
);

const TWO_GROUPS_GRAPH = makeGraph(
  ["s", "a", "b", "b2", "c", "d", "e", "f", "t"],
  [
    ["s", "a"],
    ["s", "b"],
    ["b", "b2"],
    ["s", "c"],
    ["a", "d"],
    ["b2", "d"],
    ["c", "d"],
    ["d", "e"],
    ["d", "f"],
    ["e", "t"],
    ["f", "t"],
  ],
);

describe("getInsertionSites", () => {
  it("为每条边与扇出/扇入点生成锚点并携带受影响边", () => {
    const result = layoutGraph(COMPLEX_GRAPH);
    const sites = getInsertionSites({ graph: COMPLEX_GRAPH, edgeRoutes: result.routes });

    expect(edgeIds(sites)).toEqual([
      "Start->A",
      "C->End",
      "A->B1",
      "B1->C",
      "A->B2-1",
      "B2-1->B2-2",
      "B2-2->C",
      "A->B3",
      "B3->C",
    ]);
    const outgoing = sites.find((site) => site.key === "main:[1]->[2]");
    expect(outgoing).toMatchObject({
      key: "main:[1]->[2]",
      kind: "main",
      endpoints: { from: "A", to: { type: "group", index: 1 } },
      relation: { edgeIds: ["A->B1", "A->B2-1", "A->B3"], scope: "port" },
    });
    const incoming = sites.find((site) => site.key === "main:[2]->[3]");
    expect(incoming).toMatchObject({
      kind: "main",
      endpoints: { from: { type: "group", index: 1 }, to: "C" },
      relation: { edgeIds: ["B1->C", "B2-2->C", "B3->C"], scope: "port" },
    });
    expect(minPairDistance(sites.map((site) => site.point))).toBeGreaterThanOrEqual(24);
  });

  it("四方向与多种串并联结构下目标均保持最小间距", () => {
    for (const graph of [COMPLEX_GRAPH, BASIC_GRAPH, TWO_GROUPS_GRAPH]) {
      for (const direction of ["LR", "RL", "TB", "BT"] as const) {
        const result = layoutGraph(graph, { direction });
        const sites = getInsertionSites({ graph, edgeRoutes: result.routes });
        expect(sites.length).toBeGreaterThanOrEqual(graph.edges.length);
        expect(minPairDistance(sites.map((site) => site.point))).toBeGreaterThanOrEqual(24);
      }
    }
  });

  it("间距不足时省略目标，markerSize 可调整阈值", () => {
    const tight = layoutGraph(COMPLEX_GRAPH, { rankGap: 16, nodeGap: 4 });
    const defaultSites = getInsertionSites({ graph: COMPLEX_GRAPH, edgeRoutes: tight.routes });
    const smallSites = getInsertionSites(
      { graph: COMPLEX_GRAPH, edgeRoutes: tight.routes },
      { markerSize: 8 },
    );

    expect(defaultSites.length).toBeLessThan(smallSites.length);
    expect(minPairDistance(defaultSites.map((site) => site.point))).toBeGreaterThanOrEqual(24);
    expect(minPairDistance(smallSites.map((site) => site.point))).toBeGreaterThanOrEqual(8);
  });

  it("没有独占子段或公共干线的位置不返回", () => {
    const graph = makeGraph(
      ["a", "b", "c", "d"],
      [
        ["a", "b"],
        ["c", "d"],
      ],
    );
    const overlapping: XYPosition[] = [
      { x: 0, y: 0 },
      { x: 100, y: 0 },
    ];
    const sites = getInsertionSites({
      graph,
      edgeRoutes: new Map([
        ["a->b", overlapping],
        ["c->d", overlapping],
      ]),
    });
    expect(sites).toEqual([]);
  });

  it("可用线段短于标记直径时省略，缩小子目标后可返回", () => {
    const graph = makeGraph(["a", "b"], [["a", "b"]]);
    const route: XYPosition[] = [
      { x: 0, y: 0 },
      { x: 10, y: 0 },
    ];
    const edgeRoutes = new Map([["a->b", route]]);

    expect(getInsertionSites({ graph, edgeRoutes })).toEqual([]);
    expect(getInsertionSites({ graph, edgeRoutes }, { markerSize: 8 })).toEqual([
      {
        key: "main:Source->Target",
        kind: "main",
        endpoints: { from: "a", to: "b" },
        relation: { edgeIds: ["a->b"], scope: "edge" },
        point: { x: 5, y: 0 },
      },
    ]);
  });

  it("分叉边目标落在主轴进入段，而非垂直总线", () => {
    const graph = makeGraph(
      ["a", "b", "c", "d"],
      [
        ["a", "b"],
        ["a", "c"],
        ["a", "d"],
      ],
    );
    const siteOf = (edgeRoutes: Map<string, XYPosition[]>, edgeId: string) =>
      getInsertionSites({ graph, edgeRoutes }).find(
        (site) =>
          site.kind === "main" &&
          site.relation.scope === "edge" &&
          site.relation.edgeIds[0] === edgeId,
      )?.point;

    // LR：主轴水平，总线垂直；垂直独占段（122）长于水平进入段（100）
    const lrRoutes: XYPosition[][] = [
      [
        { x: 0, y: 0 },
        { x: 100, y: 0 },
        { x: 100, y: -122 },
        { x: 200, y: -122 },
      ],
      [
        { x: 0, y: 0 },
        { x: 100, y: 0 },
        { x: 100, y: 0 },
        { x: 200, y: 0 },
      ],
      [
        { x: 0, y: 0 },
        { x: 100, y: 0 },
        { x: 100, y: 122 },
        { x: 200, y: 122 },
      ],
    ];
    const lr = new Map([
      ["a->b", lrRoutes[0]],
      ["a->c", lrRoutes[1]],
      ["a->d", lrRoutes[2]],
    ]);
    expect(siteOf(lr, "a->b")).toEqual({ x: 150, y: -122 });
    expect(siteOf(lr, "a->d")).toEqual({ x: 150, y: 122 });

    // TB：主轴垂直，总线水平；偏好随主轴翻转
    const tb = new Map([
      [
        "a->b",
        [
          { x: 0, y: 0 },
          { x: -122, y: 0 },
          { x: -122, y: 60 },
        ],
      ],
      [
        "a->c",
        [
          { x: 0, y: 0 },
          { x: 0, y: 0 },
          { x: 0, y: 60 },
        ],
      ],
      [
        "a->d",
        [
          { x: 0, y: 0 },
          { x: 122, y: 0 },
          { x: 122, y: 60 },
        ],
      ],
    ]);
    expect(siteOf(tb, "a->b")).toEqual({ x: -122, y: 30 });
    expect(siteOf(tb, "a->d")).toEqual({ x: 122, y: 30 });
  });

  it("隐藏 junction 分隔两组并行时只生成一个间隙目标", () => {
    const graph = makeGraph(
      ["s", "a1", "a2", "j", "b1", "b2", "t"],
      [
        ["s", "a1"],
        ["s", "a2"],
        ["a1", "j"],
        ["a2", "j"],
        ["j", "b1"],
        ["j", "b2"],
        ["b1", "t"],
        ["b2", "t"],
      ],
    );
    graph.nodes = graph.nodes.map((node) =>
      node.id === "j"
        ? { ...node, type: "junction", width: 0, height: 0, interactive: false }
        : node,
    );
    const dimensions = new Map(
      graph.nodes.map((node) => [node.id, { width: node.width ?? 120, height: node.height ?? 40 }]),
    );
    const result = stDagLayoutEngine({
      nodes: graph.nodes,
      edges: graph.edges,
      dimensions,
      options: {
        direction: "LR",
        rankGap: 120,
        nodeGap: 24,
        crossAlign: "center",
        mainAlign: "source",
      },
    });
    if (!result.status.certified) throw new Error(result.status.reason ?? "布局未认证");
    const sites = getInsertionSites({ graph, edgeRoutes: result.routes }, { markerSize: 30 });

    const jSites = sites.filter(
      (site) =>
        site.kind === "main" &&
        site.relation.scope === "port" &&
        site.relation.anchorNodeId === "j",
    );
    expect(jSites).toEqual([
      {
        key: "main:[1]->[2]",
        kind: "main",
        endpoints: { from: { type: "group", index: 1 }, to: { type: "group", index: 2 } },
        point: { x: 720, y: 0 },
        relation: { edgeIds: ["j->b1", "j->b2"], scope: "port", anchorNodeId: "j" },
      },
    ]);
    expect(edgeIds(sites)).toEqual([
      "s->a1",
      "a1->j",
      "s->a2",
      "a2->j",
      "j->b1",
      "b1->t",
      "j->b2",
      "b2->t",
    ]);
  });
  it("并行组生成分支新增槽位（含中间位置）", () => {
    const graph = makeGraph(
      ["s", "a", "b", "c", "t"],
      [
        ["s", "a"],
        ["s", "b"],
        ["s", "c"],
        ["a", "t"],
        ["b", "t"],
        ["c", "t"],
      ],
    );
    const result = layoutGraph(graph, { rankGap: 120 });
    const sites = getInsertionSites(
      { graph, edgeRoutes: result.routes },
      { markerSize: 30, branchSlots: true },
    );
    const slots = sites.filter((s) => s.kind === "branch" && s.relation.scope !== "branch-inner");
    expect(slots).toHaveLength(4);
    expect(slots.map((s) => (s.kind === "branch" ? s.between : null))).toEqual([
      [null, 0],
      [2, null],
      [0, 1],
      [1, 2],
    ]);
    expect(
      slots.every((s) => s.kind === "branch" && s.endpoints.from === "s" && s.endpoints.to === "t"),
    ).toBe(true);
    expect(
      slots
        .filter((s) => s.kind === "branch" && s.relation.scope !== "middle")
        .every((s) => s.kind === "branch" && s.previewPath.length === 4),
    ).toBe(true);
    expect(
      slots
        .filter((s) => s.kind === "branch" && s.relation.scope === "middle")
        .every((s) => s.kind === "branch" && s.previewPath.length === 2),
    ).toBe(true);
  });

  it("串行单节点生成上下并行槽位", () => {
    const graph = makeGraph(
      ["s", "a", "t"],
      [
        ["s", "a"],
        ["a", "t"],
      ],
    );
    const result = layoutGraph(graph, { rankGap: 120 });
    const sites = getInsertionSites(
      { graph, edgeRoutes: result.routes },
      { markerSize: 30, branchSlots: true },
    );
    const slots = sites.filter((s) => s.kind === "branch");
    expect(slots).toHaveLength(2);
    expect(slots.map((s) => (s.kind === "branch" ? s.between : null))).toEqual([
      [null, 0],
      [0, null],
    ]);
    expect(slots[0].point.y).toBeLessThan(slots[1].point.y);
  });
  it("单入多出/多入1出串行节点也生成并行槽位", () => {
    const fanOut = makeGraph(
      ["s", "a", "b", "c", "t"],
      [
        ["s", "a"],
        ["a", "b"],
        ["a", "c"],
        ["b", "t"],
        ["c", "t"],
      ],
    );
    const fanOutResult = layoutGraph(fanOut, { rankGap: 120 });
    const fanOutSlots = getInsertionSites(
      { graph: fanOut, edgeRoutes: fanOutResult.routes },
      { markerSize: 30, branchSlots: true },
    ).filter((s) => s.kind === "branch" && s.relation.anchorNodeId === "a");
    expect(fanOutSlots).toHaveLength(2);

    const fanIn = makeGraph(
      ["s", "b", "c", "a", "t"],
      [
        ["s", "b"],
        ["s", "c"],
        ["b", "a"],
        ["c", "a"],
        ["a", "t"],
      ],
    );
    const fanInResult = layoutGraph(fanIn, { rankGap: 120 });
    const fanInSlots = getInsertionSites(
      { graph: fanIn, edgeRoutes: fanInResult.routes },
      { markerSize: 30, branchSlots: true },
    ).filter((s) => s.kind === "branch" && s.relation.anchorNodeId === "a");
    expect(fanInSlots).toHaveLength(2);
  });
});

describe("getMoveSites", () => {
  const CHAIN = makeGraph(
    ["s", "a", "b", "t"],
    [
      ["s", "a"],
      ["a", "b"],
      ["b", "t"],
    ],
  );
  const CHAIN_ROUTES = new Map<string, XYPosition[]>([
    [
      "s->a",
      [
        { x: 100, y: 20 },
        { x: 200, y: 20 },
      ],
    ],
    [
      "a->b",
      [
        { x: 300, y: 20 },
        { x: 400, y: 20 },
      ],
    ],
    [
      "b->t",
      [
        { x: 500, y: 20 },
        { x: 600, y: 20 },
      ],
    ],
  ]);

  it("排除相邻边原位目标与无效移动，只保留可改变图结构的目标", () => {
    expect(getMoveSites({ graph: CHAIN, edgeRoutes: CHAIN_ROUTES }, "a")).toEqual([
      {
        key: "main:[2]->Target",
        kind: "main",
        endpoints: { from: "b", to: "t" },
        relation: { edgeIds: ["b->t"], scope: "edge" },
        point: { x: 550, y: 20 },
      },
    ]);
    expect(getMoveSites({ graph: CHAIN, edgeRoutes: CHAIN_ROUTES }, "missing")).toEqual([]);
  });

  it("纯过滤：不产生新端口点位，仅过滤被拖节点相邻点位", () => {
    const graph = makeGraph(
      ["s", "a", "b", "c", "t"],
      [
        ["s", "a"],
        ["a", "b"],
        ["b", "t"],
        ["s", "c"],
        ["c", "t"],
      ],
    );
    // s->a 与 s->c 不共享公共前缀（没有 node-out 端口），s->a 的边目标应映射为“插到 s 后”
    const routes = new Map<string, XYPosition[]>([
      [
        "s->a",
        [
          { x: 0, y: 20 },
          { x: 100, y: 0 },
          { x: 200, y: 0 },
        ],
      ],
      [
        "s->c",
        [
          { x: 0, y: 20 },
          { x: 100, y: 40 },
          { x: 200, y: 40 },
        ],
      ],
      [
        "a->b",
        [
          { x: 300, y: 0 },
          { x: 400, y: 0 },
        ],
      ],
      [
        "b->t",
        [
          { x: 500, y: 0 },
          { x: 600, y: 0 },
        ],
      ],
      [
        "c->t",
        [
          { x: 300, y: 40 },
          { x: 600, y: 40 },
        ],
      ],
    ]);
    const sites = getMoveSites({ graph, edgeRoutes: routes }, "a");
    expect(
      sites.some(
        (site) =>
          site.kind === "branch" &&
          site.relation.scope === "branch-inner" &&
          (site.endpoints.from === "a" || site.endpoints.to === "a"),
      ),
    ).toBe(false);
    expect(
      sites.every(
        (site) =>
          site.kind !== "main" || (site.endpoints.from !== "a" && site.endpoints.to !== "a"),
      ),
    ).toBe(true);
    expect(
      sites.some(
        (site) =>
          (site.kind === "main" && site.relation.edgeIds[0] === "b->t") ||
          (site.kind === "branch" && site.relation.edgeIds?.[0] === "b->t"),
      ),
    ).toBe(true);
  });

  it("分支槽位支持移动节点进入已有并行组", () => {
    const graph = makeGraph(
      ["s", "a", "b", "t", "x"],
      [
        ["s", "a"],
        ["s", "b"],
        ["a", "t"],
        ["b", "t"],
        ["t", "x"],
      ],
    );
    const result = layoutGraph(graph, { rankGap: 120 });
    const sites = getMoveSites({ graph, edgeRoutes: result.routes }, "x", {
      markerSize: 30,
      branchSlots: true,
    });
    const slots = sites.filter((s) => s.kind === "branch");
    expect(
      slots.some((s) => s.kind === "branch" && s.endpoints.from === "s" && s.endpoints.to === "t"),
    ).toBe(true);
  });
});
