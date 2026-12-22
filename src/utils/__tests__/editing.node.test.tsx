import { describe, expect, it } from "vite-plus/test";
import type { StDagEdge, StDagNode } from "../../types/st.ts";
import {
  deleteNodes,
  insertNodeAfterNode,
  insertNodeBeforeNode,
  insertNodeOnEdge,
  insertNodeParallelToNode,
  insertParallelBranch,
  moveNodeAfterNode,
  moveNodeBeforeNode,
  moveNodeToEdge,
  moveNodeToParallelAnchor,
  moveNodeToParallelBranch,
} from "../editing.ts";
import type { StDagEditOutcome } from "../../types/canvas.ts";

function makeGraph(nodes: string[], edges: Array<[string, string]>) {
  return {
    nodes: nodes.map((id): StDagNode => ({ id })),
    edges: edges.map(([source, target]): StDagEdge => ({ source, target })),
  };
}

function edgePairs(edges: StDagEdge[]): string[] {
  return edges.map((edge) => `${edge.source}->${edge.target}`).sort();
}

function expectFailure(outcome: StDagEditOutcome) {
  if (outcome.ok) throw new Error("预期编辑被拒绝");
  return outcome;
}

describe("insertNodeOnEdge", () => {
  it("把 u->v 拆成 u->new->v", () => {
    const graph = makeGraph(
      ["s", "a", "b", "t"],
      [
        ["s", "a"],
        ["a", "b"],
        ["b", "t"],
      ],
    );

    const outcome = insertNodeOnEdge(graph.nodes, graph.edges, "a->b", { id: "x" });
    if (!outcome.ok) throw new Error(outcome.message);

    expect(outcome.nodes.map((node) => node.id)).toEqual(["s", "a", "b", "t", "x"]);
    expect(edgePairs(outcome.edges)).toEqual(["a->x", "b->t", "s->a", "x->b"]);
  });

  it("拒绝重复节点 id", () => {
    const graph = makeGraph(["a", "b"], [["a", "b"]]);
    const outcome = insertNodeOnEdge(graph.nodes, graph.edges, "a->b", { id: "a" });

    expect(expectFailure(outcome).code).toBe("duplicate-node-id");
  });

  it("拒绝重复边", () => {
    const graph = makeGraph(
      ["a", "b"],
      [
        ["a", "b"],
        ["a", "y"],
      ],
    );
    const outcome = insertNodeOnEdge(graph.nodes, graph.edges, "a->b", { id: "y" });

    expect(expectFailure(outcome).code).toBe("duplicate-edge");
  });

  it("拒绝自环", () => {
    const graph = makeGraph(["a"], [["a", "a"]]);
    const outcome = insertNodeOnEdge(graph.nodes, graph.edges, "a->a", { id: "x" });

    expect(expectFailure(outcome).code).toBe("self-loop");
  });

  it("拒绝不存在的边", () => {
    const graph = makeGraph(["a", "b"], [["a", "b"]]);
    const outcome = insertNodeOnEdge(graph.nodes, graph.edges, "missing", { id: "x" });

    expect(expectFailure(outcome).code).toBe("edge-not-found");
  });
});

describe("insertNodeAfterNode", () => {
  const graph = makeGraph(
    ["s", "a", "b", "c", "t"],
    [
      ["s", "a"],
      ["a", "b"],
      ["a", "c"],
      ["b", "t"],
      ["c", "t"],
    ],
  );

  it("拆开节点全部出边：a->x->原后继", () => {
    const outcome = insertNodeAfterNode(graph.nodes, graph.edges, "a", { id: "x" });
    if (!outcome.ok) throw new Error(outcome.message);

    expect(edgePairs(outcome.edges)).toEqual(["a->x", "b->t", "c->t", "s->a", "x->b", "x->c"]);
  });

  it("拒绝重复节点 id、不存在的节点与无出边节点", () => {
    expect(
      expectFailure(insertNodeAfterNode(graph.nodes, graph.edges, "a", { id: "b" })).code,
    ).toBe("duplicate-node-id");
    expect(
      expectFailure(insertNodeAfterNode(graph.nodes, graph.edges, "missing", { id: "x" })).code,
    ).toBe("node-not-found");
    expect(
      expectFailure(insertNodeAfterNode(graph.nodes, graph.edges, "t", { id: "x" })).code,
    ).toBe("no-outgoing-edge");
  });

  it("隐藏 junction 分隔节点时替换 junction，避免双串行", () => {
    const outcome = insertNodeAfterNode(
      [
        { id: "s" },
        { id: "a1" },
        { id: "a2" },
        { id: "j", type: "junction", interactive: false, width: 0, height: 0 },
        { id: "b1" },
        { id: "b2" },
        { id: "t" },
      ],
      [
        { source: "s", target: "a1" },
        { source: "s", target: "a2" },
        { source: "a1", target: "j" },
        { source: "a2", target: "j" },
        { source: "j", target: "b1" },
        { source: "j", target: "b2" },
        { source: "b1", target: "t" },
        { source: "b2", target: "t" },
      ],
      "j",
      { id: "x" },
    );
    expect(outcome).toMatchObject({
      ok: true,
      nodes: [
        { id: "s" },
        { id: "a1" },
        { id: "a2" },
        { id: "b1" },
        { id: "b2" },
        { id: "t" },
        { id: "x" },
      ],
    });
    if (!outcome.ok) throw new Error("expected ok");
    expect(outcome.edges.map((edge) => `${edge.source}->${edge.target}`)).toEqual([
      "s->a1",
      "s->a2",
      "b1->t",
      "b2->t",
      "a1->x",
      "a2->x",
      "x->b1",
      "x->b2",
    ]);
  });
});

describe("insertNodeBeforeNode", () => {
  const graph = makeGraph(
    ["s", "a", "b", "c", "t"],
    [
      ["s", "a"],
      ["s", "b"],
      ["a", "c"],
      ["b", "c"],
      ["c", "t"],
    ],
  );

  it("拆开节点全部入边：原前驱->x->c", () => {
    const outcome = insertNodeBeforeNode(graph.nodes, graph.edges, "c", { id: "x" });
    if (!outcome.ok) throw new Error(outcome.message);

    expect(edgePairs(outcome.edges)).toEqual(["a->x", "b->x", "c->t", "s->a", "s->b", "x->c"]);
  });

  it("拒绝重复节点 id、不存在的节点与无入边节点", () => {
    expect(
      expectFailure(insertNodeBeforeNode(graph.nodes, graph.edges, "c", { id: "a" })).code,
    ).toBe("duplicate-node-id");
    expect(
      expectFailure(insertNodeBeforeNode(graph.nodes, graph.edges, "missing", { id: "x" })).code,
    ).toBe("node-not-found");
    expect(
      expectFailure(insertNodeBeforeNode(graph.nodes, graph.edges, "s", { id: "x" })).code,
    ).toBe("no-incoming-edge");
  });

  it("隐藏 junction 分隔节点时替换 junction，避免双串行", () => {
    const outcome = insertNodeBeforeNode(
      [
        { id: "s" },
        { id: "a1" },
        { id: "a2" },
        { id: "j", type: "junction", interactive: false, width: 0, height: 0 },
        { id: "b1" },
        { id: "b2" },
        { id: "t" },
      ],
      [
        { source: "s", target: "a1" },
        { source: "s", target: "a2" },
        { source: "a1", target: "j" },
        { source: "a2", target: "j" },
        { source: "j", target: "b1" },
        { source: "j", target: "b2" },
        { source: "b1", target: "t" },
        { source: "b2", target: "t" },
      ],
      "j",
      { id: "x" },
    );
    expect(outcome).toMatchObject({
      ok: true,
      nodes: [
        { id: "s" },
        { id: "a1" },
        { id: "a2" },
        { id: "b1" },
        { id: "b2" },
        { id: "t" },
        { id: "x" },
      ],
    });
    if (!outcome.ok) throw new Error("expected ok");
    expect(outcome.edges.map((edge) => `${edge.source}->${edge.target}`)).toEqual([
      "s->a1",
      "s->a2",
      "b1->t",
      "b2->t",
      "a1->x",
      "a2->x",
      "x->b1",
      "x->b2",
    ]);
  });
});

describe("deleteNodes", () => {
  it("链式节点折叠为 pred->succ", () => {
    const graph = makeGraph(
      ["s", "x", "t"],
      [
        ["s", "x"],
        ["x", "t"],
      ],
    );
    const outcome = deleteNodes(graph.nodes, graph.edges, ["x"]);
    if (!outcome.ok) throw new Error(outcome.message);

    expect(outcome.nodes.map((node) => node.id)).toEqual(["s", "t"]);
    expect(edgePairs(outcome.edges)).toEqual(["s->t"]);
  });

  it("纯分叉与纯汇合节点直接重连前后驱", () => {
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
    const outOutcome = deleteNodes(fanOut.nodes, fanOut.edges, ["a"]);
    if (!outOutcome.ok) throw new Error(outOutcome.message);
    expect(edgePairs(outOutcome.edges)).toEqual(["b->t", "c->t", "s->b", "s->c"]);

    const fanIn = makeGraph(
      ["s", "a", "b", "c", "t"],
      [
        ["s", "a"],
        ["s", "b"],
        ["a", "c"],
        ["b", "c"],
        ["c", "t"],
      ],
    );
    const inOutcome = deleteNodes(fanIn.nodes, fanIn.edges, ["c"]);
    if (!inOutcome.ok) throw new Error(inOutcome.message);
    expect(edgePairs(inOutcome.edges)).toEqual(["a->t", "b->t", "s->a", "s->b"]);
  });

  it("多入多出节点替换为不可交互的空白 junction 节点", () => {
    const graph = makeGraph(
      ["s", "a", "b", "x", "c", "d", "t"],
      [
        ["s", "a"],
        ["s", "b"],
        ["a", "x"],
        ["b", "x"],
        ["x", "c"],
        ["x", "d"],
        ["c", "t"],
        ["d", "t"],
      ],
    );
    const outcome = deleteNodes(graph.nodes, graph.edges, ["x"]);
    if (!outcome.ok) throw new Error(outcome.message);

    const junction = outcome.nodes.find((node) => node.id === "__st_dag_junction_1");
    expect(junction).toMatchObject({
      type: "junction",
      width: 0,
      height: 0,
      interactive: false,
    });
    expect(outcome.nodes.some((node) => node.id === "x")).toBe(false);
    expect(edgePairs(outcome.edges)).toEqual([
      "__st_dag_junction_1->c",
      "__st_dag_junction_1->d",
      "a->__st_dag_junction_1",
      "b->__st_dag_junction_1",
      "c->t",
      "d->t",
      "s->a",
      "s->b",
    ]);
  });

  it("junction id 与现有节点冲突时递增", () => {
    const graph = makeGraph(
      ["s", "a", "b", "x", "c", "d", "t", "__st_dag_junction_1"],
      [
        ["s", "a"],
        ["s", "b"],
        ["a", "x"],
        ["b", "x"],
        ["x", "c"],
        ["x", "d"],
        ["c", "t"],
        ["d", "t"],
      ],
    );
    const outcome = deleteNodes(graph.nodes, graph.edges, ["x"]);
    if (!outcome.ok) throw new Error(outcome.message);

    expect(outcome.nodes.some((node) => node.id === "__st_dag_junction_2")).toBe(true);
  });

  it("批量删除相邻节点按整体边界重连", () => {
    const graph = makeGraph(
      ["s", "a", "b", "t"],
      [
        ["s", "a"],
        ["a", "b"],
        ["b", "t"],
      ],
    );
    const outcome = deleteNodes(graph.nodes, graph.edges, ["a", "b", "a"]);
    if (!outcome.ok) throw new Error(outcome.message);

    expect(outcome.nodes.map((node) => node.id)).toEqual(["s", "t"]);
    expect(edgePairs(outcome.edges)).toEqual(["s->t"]);
  });

  it("默认允许删除源/汇，拒绝不可交互节点、不存在的节点与删空全部节点", () => {
    const graph = makeGraph(
      ["s", "x", "t"],
      [
        ["s", "x"],
        ["x", "t"],
      ],
    );
    const removedSource = deleteNodes(graph.nodes, graph.edges, ["s"]);
    if (!removedSource.ok) throw new Error(removedSource.message);
    expect(removedSource.nodes.map((node) => node.id)).toEqual(["x", "t"]);
    expect(edgePairs(removedSource.edges)).toEqual(["x->t"]);

    const removedSink = deleteNodes(graph.nodes, graph.edges, ["t"]);
    if (!removedSink.ok) throw new Error(removedSink.message);
    expect(removedSink.nodes.map((node) => node.id)).toEqual(["s", "x"]);
    expect(edgePairs(removedSink.edges)).toEqual(["s->x"]);

    expect(expectFailure(deleteNodes(graph.nodes, graph.edges, ["missing"])).code).toBe(
      "node-not-found",
    );
    expect(expectFailure(deleteNodes(graph.nodes, graph.edges, ["s", "x", "t"])).code).toBe(
      "undeletable-node",
    );

    const locked = graph.nodes.map((node) =>
      node.id === "x" ? { ...node, interactive: false } : node,
    );
    expect(expectFailure(deleteNodes(locked, graph.edges, ["x"])).code).toBe("undeletable-node");
  });

  it("删除单节点并行分支后移除该分支，只剩一条分支时合并为串行", () => {
    const graph = makeGraph(
      ["s", "a", "b", "t"],
      [
        ["s", "a"],
        ["s", "b"],
        ["a", "t"],
        ["b", "t"],
      ],
    );
    const outcome = deleteNodes(graph.nodes, graph.edges, ["a"]);
    if (!outcome.ok) throw new Error(outcome.message);
    expect(outcome.nodes.map((node) => node.id)).toEqual(["s", "b", "t"]);
    expect(edgePairs(outcome.edges)).toEqual(["b->t", "s->b"]);

    const both = deleteNodes(graph.nodes, graph.edges, ["a", "b"]);
    if (!both.ok) throw new Error(both.message);
    expect(both.nodes.map((node) => node.id)).toEqual(["s", "t"]);
    expect(edgePairs(both.edges)).toEqual(["s->t"]);
  });

  it("三路并行删除一条分支保持并行，再删一条合并为串行", () => {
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
    const first = deleteNodes(graph.nodes, graph.edges, ["a"]);
    if (!first.ok) throw new Error(first.message);
    expect(edgePairs(first.edges)).toEqual(["b->t", "c->t", "s->b", "s->c"]);

    const second = deleteNodes(first.nodes, first.edges, ["b"]);
    if (!second.ok) throw new Error(second.message);
    expect(second.nodes.map((node) => node.id)).toEqual(["s", "c", "t"]);
    expect(edgePairs(second.edges)).toEqual(["c->t", "s->c"]);
  });

  it("多节点并行分支内删除折叠链，删空整条分支后移除分支", () => {
    const graph = makeGraph(
      ["s", "a1", "a2", "b1", "b2", "t"],
      [
        ["s", "a1"],
        ["a1", "a2"],
        ["a2", "t"],
        ["s", "b1"],
        ["b1", "b2"],
        ["b2", "t"],
      ],
    );
    const partial = deleteNodes(graph.nodes, graph.edges, ["a2"]);
    if (!partial.ok) throw new Error(partial.message);
    expect(edgePairs(partial.edges)).toEqual(["a1->t", "b1->b2", "b2->t", "s->a1", "s->b1"]);

    const wholeBranch = deleteNodes(graph.nodes, graph.edges, ["a1", "a2"]);
    if (!wholeBranch.ok) throw new Error(wholeBranch.message);
    expect(wholeBranch.nodes.map((node) => node.id)).toEqual(["s", "b1", "b2", "t"]);
    expect(edgePairs(wholeBranch.edges)).toEqual(["b1->b2", "b2->t", "s->b1"]);
  });

  it("批量删空节点后的并行组不会产生重复边", () => {
    const graph = makeGraph(
      ["s", "a", "b", "x", "c", "d", "t"],
      [
        ["s", "a"],
        ["s", "b"],
        ["a", "x"],
        ["b", "x"],
        ["x", "c"],
        ["x", "d"],
        ["c", "t"],
        ["d", "t"],
      ],
    );
    const outcome = deleteNodes(graph.nodes, graph.edges, ["c", "d"]);
    if (!outcome.ok) throw new Error(outcome.message);
    expect(outcome.nodes.map((node) => node.id)).toEqual(["s", "a", "b", "x", "t"]);
    expect(edgePairs(outcome.edges)).toEqual(["a->x", "b->x", "s->a", "s->b", "x->t"]);
  });

  it("重连产生重复边时整体拒绝", () => {
    const graph = makeGraph(
      ["s", "a", "b", "t"],
      [
        ["s", "a"],
        ["a", "b"],
        ["s", "b"],
        ["b", "t"],
      ],
    );
    const outcome = deleteNodes(graph.nodes, graph.edges, ["a"]);

    expect(expectFailure(outcome).code).toBe("duplicate-edge");
  });

  it("空 id 列表返回原图", () => {
    const graph = makeGraph(["s", "t"], [["s", "t"]]);
    const outcome = deleteNodes(graph.nodes, graph.edges, []);
    if (!outcome.ok) throw new Error(outcome.message);

    expect(outcome.nodes).toBe(graph.nodes);
    expect(outcome.edges).toBe(graph.edges);
  });
});

describe("moveNodeToEdge", () => {
  const graph = makeGraph(
    ["s", "a", "x", "b", "t", "c", "d"],
    [
      ["s", "a"],
      ["a", "x"],
      ["x", "b"],
      ["b", "t"],
      ["s", "c"],
      ["c", "d"],
      ["d", "t"],
    ],
  );

  it("修复原位置后把链式节点插入目标边", () => {
    const outcome = moveNodeToEdge(graph.nodes, graph.edges, "x", "c->d");
    if (!outcome.ok) throw new Error(outcome.message);

    expect(outcome.nodes.map((node) => node.id).sort()).toEqual(
      graph.nodes.map((node) => node.id).sort(),
    );
    expect(edgePairs(outcome.edges)).toEqual([
      "a->b",
      "b->t",
      "c->x",
      "d->t",
      "s->a",
      "s->c",
      "x->d",
    ]);
  });

  it("源/汇节点移动在纯编辑层不做整图校验（由画布事务拦截）", () => {
    const sourceMove = moveNodeToEdge(graph.nodes, graph.edges, "s", "c->d");
    const targetMove = moveNodeToEdge(graph.nodes, graph.edges, "t", "c->d");
    // 纯编辑层允许产出候选图；事务层会因 stDAG 约束拒绝
    expect(sourceMove.ok).toBe(true);
    expect(targetMove.ok).toBe(true);
  });

  it("支持移动分叉/汇合节点（按删除重连语义摘除后插入）", () => {
    const branchGraph = makeGraph(
      ["s", "a", "b", "x", "t"],
      [
        ["s", "a"],
        ["a", "x"],
        ["a", "b"],
        ["x", "t"],
        ["b", "t"],
      ],
    );
    const outcome = moveNodeToEdge(branchGraph.nodes, branchGraph.edges, "a", "x->t");
    if (!outcome.ok) throw new Error(outcome.message);
    expect(outcome.nodes.find((node) => node.id === "a")).toBeTruthy();
    expect(edgePairs(outcome.edges)).toContain("x->a");
    expect(edgePairs(outcome.edges)).toContain("a->t");
  });

  it("并行分支中的链式节点可移到同组另一分支后", () => {
    const parallel = makeGraph(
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
    // ["s", [["a"], ["b"], ["c"]], "t"]，a 移到 b 后 => ["s", [["b", "a"], ["c"]], "t"]
    const outcome = moveNodeToEdge(parallel.nodes, parallel.edges, "a", "b->t");
    if (!outcome.ok) throw new Error(outcome.message);
    expect(edgePairs(outcome.edges)).toEqual(["a->t", "b->a", "c->t", "s->b", "s->c"]);
  });

  it("拒绝把节点移动到自身相邻边", () => {
    const outcome = moveNodeToEdge(graph.nodes, graph.edges, "x", "a->x");

    expect(expectFailure(outcome).code).toBe("incident-edge");
  });

  it("拒绝修复原位置时产生重复边", () => {
    const duplicateRepair = makeGraph(
      ["s", "a", "x", "b", "t", "c", "d"],
      [
        ["s", "a"],
        ["a", "x"],
        ["x", "b"],
        ["b", "t"],
        ["a", "b"],
        ["s", "c"],
        ["c", "d"],
        ["d", "t"],
      ],
    );
    const outcome = moveNodeToEdge(duplicateRepair.nodes, duplicateRepair.edges, "x", "c->d");

    expect(expectFailure(outcome).code).toBe("duplicate-edge");
  });

  it("拒绝自环目标边", () => {
    const selfLoop = makeGraph(
      ["s", "a", "x", "b", "t", "c"],
      [
        ["s", "a"],
        ["a", "x"],
        ["x", "b"],
        ["b", "t"],
        ["c", "c"],
      ],
    );
    const outcome = moveNodeToEdge(selfLoop.nodes, selfLoop.edges, "x", "c->c");

    expect(expectFailure(outcome).code).toBe("self-loop");
  });

  it("拒绝不存在的节点或目标边", () => {
    expect(expectFailure(moveNodeToEdge(graph.nodes, graph.edges, "missing", "c->d")).code).toBe(
      "node-not-found",
    );
    expect(expectFailure(moveNodeToEdge(graph.nodes, graph.edges, "x", "missing")).code).toBe(
      "edge-not-found",
    );
  });
});

describe("moveNodeAfterNode / moveNodeBeforeNode", () => {
  const graph = makeGraph(
    ["s", "a", "x", "b", "t", "c", "d"],
    [
      ["s", "a"],
      ["a", "x"],
      ["x", "b"],
      ["b", "t"],
      ["s", "c"],
      ["c", "d"],
      ["d", "t"],
    ],
  );

  it("支持移动到节点后方（扇出目标）", () => {
    const outcome = moveNodeAfterNode(graph.nodes, graph.edges, "x", "c");
    if (!outcome.ok) throw new Error(outcome.message);
    expect(edgePairs(outcome.edges)).toContain("a->b");
    expect(edgePairs(outcome.edges)).toContain("c->x");
    expect(edgePairs(outcome.edges)).toContain("x->d");
  });

  it("支持移动到节点前方（扇入目标）", () => {
    const outcome = moveNodeBeforeNode(graph.nodes, graph.edges, "x", "d");
    if (!outcome.ok) throw new Error(outcome.message);
    expect(edgePairs(outcome.edges)).toContain("a->b");
    expect(edgePairs(outcome.edges)).toContain("c->x");
    expect(edgePairs(outcome.edges)).toContain("x->d");
  });

  it("拒绝移动到自身", () => {
    expect(expectFailure(moveNodeAfterNode(graph.nodes, graph.edges, "x", "x")).code).toBe(
      "incident-edge",
    );
    expect(expectFailure(moveNodeBeforeNode(graph.nodes, graph.edges, "x", "x")).code).toBe(
      "incident-edge",
    );
  });
});

describe("insertParallelBranch", () => {
  it("串行节点可新增并行为一组并行分支", () => {
    const graph = makeGraph(
      ["s", "a", "t"],
      [
        ["s", "a"],
        ["a", "t"],
      ],
    );
    const outcome = insertParallelBranch(graph.nodes, graph.edges, "s", "t", { id: "b" });
    if (!outcome.ok) throw new Error(outcome.message);
    expect(outcome.nodes.map((n) => n.id)).toEqual(["s", "a", "t", "b"]);
    expect(edgePairs(outcome.edges)).toEqual(["a->t", "b->t", "s->a", "s->b"]);
  });

  it("已有并行组可新增一条分支", () => {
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
    const outcome = insertParallelBranch(graph.nodes, graph.edges, "s", "t", { id: "d" });
    if (!outcome.ok) throw new Error(outcome.message);
    expect(edgePairs(outcome.edges)).toEqual([
      "a->t",
      "b->t",
      "c->t",
      "d->t",
      "s->a",
      "s->b",
      "s->c",
      "s->d",
    ]);
  });

  it("拒绝重复节点、缺失端点和自环", () => {
    const graph = makeGraph(
      ["s", "a", "t"],
      [
        ["s", "a"],
        ["a", "t"],
      ],
    );
    expect(
      expectFailure(insertParallelBranch(graph.nodes, graph.edges, "s", "t", { id: "a" })).code,
    ).toBe("duplicate-node-id");
    expect(
      expectFailure(insertParallelBranch(graph.nodes, graph.edges, "x", "t", { id: "b" })).code,
    ).toBe("node-not-found");
    expect(
      expectFailure(insertParallelBranch(graph.nodes, graph.edges, "s", "s", { id: "b" })).code,
    ).toBe("self-loop");
  });
});

describe("moveNodeToParallelBranch", () => {
  it("移动节点到并行组成为新分支", () => {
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
    // 把 x 移到 a/b 所在并行组，成为新分支
    const outcome = moveNodeToParallelBranch(graph.nodes, graph.edges, "x", "s", "t");
    if (!outcome.ok) throw new Error(outcome.message);
    expect(edgePairs(outcome.edges)).toEqual(["a->t", "b->t", "s->a", "s->b", "s->x", "x->t"]);
  });
});

describe("insertNodeParallelToNode", () => {
  it("1入1出串行节点可直接并行化", () => {
    const graph = makeGraph(
      ["s", "a", "t"],
      [
        ["s", "a"],
        ["a", "t"],
      ],
    );
    const outcome = insertNodeParallelToNode(graph.nodes, graph.edges, "a", { id: "b" });
    if (!outcome.ok) throw new Error(outcome.message);
    expect(edgePairs(outcome.edges)).toEqual(["a->t", "b->t", "s->a", "s->b"]);
  });

  it("1入多出节点并行化时自动插入 junction 形成相邻并行组", () => {
    const graph = makeGraph(
      ["s", "a", "b", "c", "t"],
      [
        ["s", "a"],
        ["a", "b"],
        ["a", "c"],
        ["b", "t"],
        ["c", "t"],
      ],
    );
    const outcome = insertNodeParallelToNode(graph.nodes, graph.edges, "a", { id: "x" });
    if (!outcome.ok) throw new Error(outcome.message);
    const junction = outcome.nodes.find((n) => n.type === "junction");
    expect(junction).toBeTruthy();
    // s -> [[a],[x]] -> j -> [[b],[c]] -> t
    expect(edgePairs(outcome.edges)).toEqual(
      [
        "a->" + junction!.id,
        "b->t",
        "c->t",
        "s->a",
        "s->x",
        "x->" + junction!.id,
        junction!.id + "->b",
        junction!.id + "->c",
      ].sort(),
    );
  });

  it("多入1出节点并行化时自动插入 junction 形成相邻并行组", () => {
    const graph = makeGraph(
      ["s", "b", "c", "a", "t"],
      [
        ["s", "b"],
        ["s", "c"],
        ["b", "a"],
        ["c", "a"],
        ["a", "t"],
      ],
    );
    const outcome = insertNodeParallelToNode(graph.nodes, graph.edges, "a", { id: "x" });
    if (!outcome.ok) throw new Error(outcome.message);
    const junction = outcome.nodes.find((n) => n.type === "junction");
    expect(junction).toBeTruthy();
    // s -> [[b],[c]] -> j -> [[a],[x]] -> t
    expect(edgePairs(outcome.edges)).toEqual(
      [
        "a->t",
        "b->" + junction!.id,
        "c->" + junction!.id,
        "s->b",
        "s->c",
        "x->t",
        junction!.id + "->a",
        junction!.id + "->x",
      ].sort(),
    );
  });
});

describe("moveNodeToParallelAnchor", () => {
  it("移动节点到单入多出锚点旁形成并行分支", () => {
    const graph = makeGraph(
      ["s", "a", "b", "c", "t", "x"],
      [
        ["s", "a"],
        ["a", "b"],
        ["a", "c"],
        ["b", "t"],
        ["c", "t"],
        ["t", "x"],
      ],
    );
    const outcome = moveNodeToParallelAnchor(graph.nodes, graph.edges, "x", "a");
    if (!outcome.ok) throw new Error(outcome.message);
    const junction = outcome.nodes.find((n) => n.type === "junction");
    expect(junction).toBeTruthy();
    expect(outcome.nodes.some((n) => n.id === "x")).toBe(true);
  });
});
