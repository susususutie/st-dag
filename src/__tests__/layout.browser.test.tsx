import { render, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";
import StDag from "../container/StDag.tsx";
import type { PlanarityChecker, StDagEdge, StDagNode } from "../types/st.ts";
import "../styles/style.css";
import { saveScreenshot } from "./_helper.ts";

const alwaysPlanar: PlanarityChecker = { test: () => ({ planar: true }) };
const size = { width: 80, height: 40 };

function g(
  nodeIds: string[],
  pairs: Array<[string, string]>,
): { nodes: StDagNode[]; edges: StDagEdge[] } {
  return {
    nodes: nodeIds.map((id) => ({ id, ...size })),
    edges: pairs.map(([source, target]) => ({ source, target })),
  };
}

function rect(id: string): DOMRect {
  const el = document.querySelector<HTMLElement>(`[data-node-id="${id}"]`);
  if (!el) throw new Error(`缺少节点 ${id}`);
  return el.getBoundingClientRect();
}
function cx(id: string) {
  return rect(id).left + rect(id).width / 2;
}
function cy(id: string) {
  return rect(id).top + rect(id).height / 2;
}

async function renderGraph(
  graph: { nodes: StDagNode[]; edges: StDagEdge[] },
  props: Record<string, unknown> = {},
) {
  const fitView = props.fitView !== false;
  const res = render(
    <StDag
      fitView
      width={1024}
      height={768}
      nodes={graph.nodes}
      edges={graph.edges}
      planarity={alwaysPlanar}
      {...props}
    />,
  );
  await waitFor(() =>
    expect(res.container.querySelector(`[data-node-id="${graph.nodes.at(-1)!.id}"]`)).toBeTruthy(),
  );
  if (fitView) {
    await waitFor(() => {
      const vp = res.container.querySelector<HTMLElement>(".st__viewport");
      expect(vp?.style.transform).not.toBe("translate(0px, 0px) scale(1)");
    });
  }
  await saveScreenshot();
  return res;
}

describe("画布布局（真实浏览器）", () => {
  it("单串行：节点按主轴依次排列", async () => {
    await renderGraph(
      g(
        ["s", "a", "b", "t"],
        [
          ["s", "a"],
          ["a", "b"],
          ["b", "t"],
        ],
      ),
    );
    expect(cx("s")).toBeLessThan(cx("a"));
    expect(cx("a")).toBeLessThan(cx("b"));
    expect(cx("b")).toBeLessThan(cx("t"));
    // 同一主干纵向居中
    expect(Math.abs(cy("a") - cy("b"))).toBeLessThan(2);
  });

  it("单个并行：两条分支在交叉轴分开，汇合后回到主轴", async () => {
    await renderGraph(
      g(
        ["s", "a", "b", "t"],
        [
          ["s", "a"],
          ["s", "b"],
          ["a", "t"],
          ["b", "t"],
        ],
      ),
    );
    expect(cx("a")).toBeGreaterThan(cx("s"));
    expect(Math.abs(cx("a") - cx("b"))).toBeLessThan(2);
    expect(Math.abs(cy("a") - cy("b"))).toBeGreaterThan(10);
    expect(cx("t")).toBeGreaterThan(cx("a"));
  });

  it("串行+并行混合：串行段与并行段按顺序衔接", async () => {
    // s -> a -> (b,c) -> d -> t
    await renderGraph(
      g(
        ["s", "a", "b", "c", "d", "t"],
        [
          ["s", "a"],
          ["a", "b"],
          ["a", "c"],
          ["b", "d"],
          ["c", "d"],
          ["d", "t"],
        ],
      ),
    );
    expect(cx("s")).toBeLessThan(cx("a"));
    expect(cx("a")).toBeLessThan(cx("b"));
    expect(Math.abs(cx("b") - cx("c"))).toBeLessThan(2);
    expect(Math.abs(cy("b") - cy("c"))).toBeGreaterThan(10);
    expect(cx("b")).toBeLessThan(cx("d"));
    expect(cx("d")).toBeLessThan(cx("t"));
  });

  it("多个并行组：连续并行组各自分叉/汇合且不互相错位", async () => {
    // s -> (a1,a2) -> m -> (b1,b2) -> t
    await renderGraph(
      g(
        ["s", "a1", "a2", "m", "b1", "b2", "t"],
        [
          ["s", "a1"],
          ["s", "a2"],
          ["a1", "m"],
          ["a2", "m"],
          ["m", "b1"],
          ["m", "b2"],
          ["b1", "t"],
          ["b2", "t"],
        ],
      ),
    );
    for (const [p, q] of [
      ["a1", "a2"],
      ["b1", "b2"],
    ] as const) {
      expect(Math.abs(cx(p) - cx(q))).toBeLessThan(2);
      expect(Math.abs(cy(p) - cy(q))).toBeGreaterThan(10);
    }
    expect(cx("a1")).toBeLessThan(cx("m"));
    expect(cx("m")).toBeLessThan(cx("b1"));
    expect(cx("b1")).toBeLessThan(cx("t"));
  });

  it("复杂布局：多分支不同长度 + 嵌套串并联保持真实位置关系", async () => {
    // s -> (a -> a2, b, c -> c2 -> c3) -> t
    await renderGraph(
      g(
        ["s", "a", "a2", "b", "c", "c2", "c3", "t"],
        [
          ["s", "a"],
          ["s", "b"],
          ["s", "c"],
          ["a", "a2"],
          ["c", "c2"],
          ["c2", "c3"],
          ["a2", "t"],
          ["b", "t"],
          ["c3", "t"],
        ],
      ),
    );
    expect(cx("s")).toBeLessThan(cx("a"));
    expect(cx("a")).toBeLessThan(cx("a2"));
    expect(cx("a2")).toBeLessThan(cx("t"));
    // 三条分支交叉轴分离
    const ys = [cy("a"), cy("b"), cy("c")].sort((x, y) => x - y);
    expect(ys[1] - ys[0]).toBeGreaterThan(10);
    expect(ys[2] - ys[1]).toBeGreaterThan(10);
    // 同分支串行节点 y 基本一致
    expect(Math.abs(cy("a") - cy("a2"))).toBeLessThan(2);
    expect(Math.abs(cy("c") - cy("c2"))).toBeLessThan(2);
  });

  it("方向切换：TB 时主轴变为纵向", async () => {
    const graph = g(
      ["s", "a", "t"],
      [
        ["s", "a"],
        ["a", "t"],
      ],
    );
    await renderGraph(graph, { direction: "TB" });
    expect(cy("s")).toBeLessThan(cy("a"));
    expect(cy("a")).toBeLessThan(cy("t"));
    expect(Math.abs(cx("a") - cx("s"))).toBeLessThan(2);
  });
});
