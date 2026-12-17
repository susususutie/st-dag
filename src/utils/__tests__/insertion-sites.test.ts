import { describe, expect, it } from "vite-plus/test";
import type { XYPosition } from "../../types/general.ts";
import type { StDagDirection, StDagEdge, StDagGraph, StDagNode } from "../../types/st-dag.ts";
import { getInsertionSites } from "../insertion-sites.ts";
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
      align: "center",
      justify: "start",
    },
  });
  if (!result.status.certified) throw new Error(result.status.reason ?? "布局未认证");
  return result;
}

function edgeIds(sites: ReturnType<typeof getInsertionSites>): string[] {
  return sites.filter((site) => site.kind === "edge").map((site) => site.edgeId);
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

    expect(edgeIds(sites)).toEqual(
      COMPLEX_GRAPH.edges.map((edge) => `${edge.source}->${edge.target}`),
    );
    const outgoing = sites.find((site) => site.kind === "node-out");
    expect(outgoing).toMatchObject({
      kind: "node-out",
      nodeId: "A",
      edgeIds: ["A->B1", "A->B2-1", "A->B3"],
    });
    const incoming = sites.find((site) => site.kind === "node-in");
    expect(incoming).toMatchObject({
      kind: "node-in",
      nodeId: "C",
      edgeIds: ["B1->C", "B2-2->C", "B3->C"],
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
      { kind: "edge", edgeId: "a->b", point: { x: 5, y: 0 } },
    ]);
  });
});
