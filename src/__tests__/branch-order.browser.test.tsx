import { createRef } from "react";
import { act, render, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";
import StDag from "../container/StDag.tsx";
import type { StDagEditResult, StDagHandle } from "../types/canvas.ts";
import type { PlanarityChecker, StDagEdge, StDagNode } from "../types/st.ts";
import { moveNodeAfterNode, moveNodeBeforeNode } from "../utils/editing.ts";
import { buildLayoutStructure } from "../utils/layout/structure.ts";
// 浏览器测试必须加载库样式，否则节点走普通文档流，getBoundingClientRect 不可信
import "../styles/style.css";
import { saveScreenshot } from "./_helper.ts";

const alwaysPlanar: PlanarityChecker = { test: () => ({ planar: true }) };
const size = { width: 80, height: 40 };

const nodes: StDagNode[] = ["j", "c", "a", "b", "t"].map((id) => ({ id, ...size }));
const edges: StDagEdge[] = [
  { source: "j", target: "c" },
  { source: "j", target: "a" },
  { source: "a", target: "b" },
  { source: "c", target: "t" },
  { source: "b", target: "t" },
];

function top(id: string): number {
  const element = document.querySelector<HTMLElement>(`[data-node-id="${id}"]`);
  if (!element) throw new Error(`缺少节点 ${id}`);
  return element.getBoundingClientRect().top;
}

function parallelGraph(
  nodeIds: string[],
  pairs: Array<[string, string]>,
): { nodes: StDagNode[]; edges: StDagEdge[] } {
  return {
    nodes: nodeIds.map((id) => ({ id })),
    edges: pairs.map(([source, target]) => ({ source, target })),
  };
}

function expectSteps(
  result: ReturnType<typeof buildLayoutStructure>,
): Extract<ReturnType<typeof buildLayoutStructure>, { ok: true }>["structure"]["steps"] {
  if (!result.ok) throw new Error(result.reason);
  return result.structure.steps;
}

describe("并行分支顺序（真实浏览器布局）", () => {
  it("移动节点后分支槽位不互换", async () => {
    const ref = createRef<StDagHandle>();
    const { container } = render(
      <StDag
        ref={ref}
        nodes={nodes}
        edges={edges}
        planarity={alwaysPlanar}
        width={1024}
        height={768}
        fitView
      />,
    );
    await waitFor(() => expect(container.querySelector('[data-node-id="t"]')).toBeTruthy());
    await waitFor(() => {
      const vp = container.querySelector<HTMLElement>(".st__viewport");
      expect(vp?.style.transform).not.toBe("translate(0px, 0px) scale(1)");
    });
    await saveScreenshot();

    // 初始按边顺序：c 在第一个分支，a/b 在第二个分支
    expect(top("c")).toBeLessThan(top("a"));

    let moved: StDagEditResult | undefined;
    await act(async () => {
      moved = await ref.current?.moveNodeAfterNode("a", "c");
    });
    expect(moved?.ok).toBe(true);

    // a 加入 c 所在分支，二者同一行；b 留在原第二槽位
    await waitFor(() => expect(Math.abs(top("a") - top("c"))).toBeLessThan(1));
    expect(top("b")).toBeGreaterThan(top("c"));
  });

  it("移动节点后沿用上一轮分支顺序，槽位不互换 a,b/c", () => {
    let current = parallelGraph(
      ["s", "a", "b", "c", "t"],
      [
        ["s", "a"],
        ["s", "c"],
        ["a", "b"],
        ["b", "t"],
        ["c", "t"],
      ],
    );
    const first = buildLayoutStructure(current);
    if (!first.ok) throw new Error(first.reason);
    expect(expectSteps(first)).toEqual(["s", [["a", "b"], ["c"]], "t"]);

    const movedA = moveNodeAfterNode(current.nodes, current.edges, "a", "c");
    if (!movedA.ok) throw new Error(movedA.message);
    current = { nodes: movedA.nodes, edges: movedA.edges };
    const second = buildLayoutStructure(current, first.structure.branchOrder);
    if (!second.ok) throw new Error(second.reason);
    expect(expectSteps(second)).toEqual(["s", [["b"], ["c", "a"]], "t"]);

    const movedC = moveNodeAfterNode(current.nodes, current.edges, "c", "b");
    if (!movedC.ok) throw new Error(movedC.message);
    current = { nodes: movedC.nodes, edges: movedC.edges };
    const third = buildLayoutStructure(current, second.structure.branchOrder);
    if (!third.ok) throw new Error(third.reason);
    expect(expectSteps(third)).toEqual(["s", [["b", "c"], ["a"]], "t"]);
  });

  it("移动节点后沿用上一轮分支顺序，槽位不互换 c/a,b", () => {
    let current = parallelGraph(
      ["s", "c", "a", "b", "t"],
      [
        ["s", "c"],
        ["s", "a"],
        ["a", "b"],
        ["c", "t"],
        ["b", "t"],
      ],
    );
    const first = buildLayoutStructure(current);
    if (!first.ok) throw new Error(first.reason);
    expect(expectSteps(first)).toEqual(["s", [["c"], ["a", "b"]], "t"]);

    const movedA = moveNodeAfterNode(current.nodes, current.edges, "a", "c");
    if (!movedA.ok) throw new Error(movedA.message);
    current = { nodes: movedA.nodes, edges: movedA.edges };
    const second = buildLayoutStructure(current, first.structure.branchOrder);
    if (!second.ok) throw new Error(second.reason);
    expect(expectSteps(second)).toEqual(["s", [["c", "a"], ["b"]], "t"]);

    const movedC = moveNodeAfterNode(current.nodes, current.edges, "c", "b");
    if (!movedC.ok) throw new Error(movedC.message);
    current = { nodes: movedC.nodes, edges: movedC.edges };
    const third = buildLayoutStructure(current, second.structure.branchOrder);
    if (!third.ok) throw new Error(third.reason);
    expect(expectSteps(third)).toEqual(["s", [["a"], ["b", "c"]], "t"]);
  });

  it("移动节点后并行链路位置保持不变", () => {
    let current = parallelGraph(
      ["s", "c", "a", "b", "t"],
      [
        ["s", "c"],
        ["s", "a"],
        ["a", "b"],
        ["c", "t"],
        ["b", "t"],
      ],
    );
    const first = buildLayoutStructure(current);
    if (!first.ok) throw new Error(first.reason);
    expect(expectSteps(first)).toEqual(["s", [["c"], ["a", "b"]], "t"]);

    const movedA = moveNodeAfterNode(current.nodes, current.edges, "a", "c");
    if (!movedA.ok) throw new Error(movedA.message);
    current = { nodes: movedA.nodes, edges: movedA.edges };
    const second = buildLayoutStructure(current, first.structure.branchOrder);
    if (!second.ok) throw new Error(second.reason);
    expect(expectSteps(second)).toEqual(["s", [["c", "a"], ["b"]], "t"]);

    const movedC = moveNodeBeforeNode(current.nodes, current.edges, "c", "b");
    if (!movedC.ok) throw new Error(movedC.message);
    current = { nodes: movedC.nodes, edges: movedC.edges };
    const third = buildLayoutStructure(current, second.structure.branchOrder);
    if (!third.ok) throw new Error(third.reason);
    expect(expectSteps(third)).toEqual(["s", [["a"], ["c", "b"]], "t"]);
  });
});
