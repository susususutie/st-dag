// @vitest-environment jsdom
import { createRef } from "react";
import { act, render, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import type { StDagHandle, StDagEditResult } from "../../types/canvas.ts";
import type { StDagEdge, StDagNode } from "../../types/st-dag.ts";
import StDag from "../StDag.tsx";
import { COMPLEX_EDGES, COMPLEX_NODES } from "./fixtures.ts";

const GRAPH = { nodes: COMPLEX_NODES, edges: COMPLEX_EDGES };

afterEach(() => {
  document.body.innerHTML = "";
});

describe("StDag 真实引擎集成", () => {
  it("当前 FlowEditorDemo 形状由内置引擎认证并渲染全部节点/边", async () => {
    const graph = GRAPH;
    const onLayoutStatus = vi.fn();
    const { container } = render(
      <StDag
        nodes={graph.nodes}
        edges={graph.edges}
        width={1200}
        height={800}
        onLayoutStatus={onLayoutStatus}
      />,
    );

    await waitFor(() => expect(onLayoutStatus).toHaveBeenCalled(), { timeout: 5000 });
    expect(onLayoutStatus).toHaveBeenCalledWith(expect.objectContaining({ certified: true }));

    for (const node of graph.nodes) {
      expect(container.querySelector(`[data-node-id="${node.id}"]`)).toBeTruthy();
    }
    for (const edge of graph.edges) {
      const id = edge.id ?? `${edge.source}->${edge.target}`;
      expect(container.querySelector(`[data-edge-id="${id}"]`)).toBeTruthy();
    }
  });

  it("删除多入多出节点后以空白 junction 补位并通过真实布局", async () => {
    const nodes: StDagNode[] = ["s", "a", "b", "x", "c", "d", "t"].map((id) => ({
      id,
      width: 100,
      height: 40,
    }));
    const edges: StDagEdge[] = [
      { source: "s", target: "a" },
      { source: "s", target: "b" },
      { source: "a", target: "x" },
      { source: "b", target: "x" },
      { source: "x", target: "c" },
      { source: "x", target: "d" },
      { source: "c", target: "t" },
      { source: "d", target: "t" },
    ];
    const ref = createRef<StDagHandle>();
    const onLayoutStatus = vi.fn();
    const { container } = render(
      <StDag
        ref={ref}
        nodes={nodes}
        edges={edges}
        width={1200}
        height={800}
        onLayoutStatus={onLayoutStatus}
      />,
    );
    await waitFor(
      () =>
        expect(onLayoutStatus).toHaveBeenCalledWith(expect.objectContaining({ certified: true })),
      { timeout: 5000 },
    );

    let result: StDagEditResult | undefined;
    await act(async () => {
      result = await ref.current?.deleteNodes(["x"]);
    });
    expect(result?.ok).toBe(true);
    const junction = ref.current?.getGraph().nodes.find((node) => node.type === "junction");
    expect(junction).toMatchObject({ interactive: false, width: 1, height: 1 });
    await waitFor(
      () => expect(container.querySelector(`[data-node-id="${junction?.id}"]`)).toBeTruthy(),
      { timeout: 5000 },
    );
    const element = container.querySelector(`[data-node-id="${junction?.id}"]`);
    expect(element?.getAttribute("data-interactive")).toBe("false");
    expect(ref.current?.getGraph().nodes.some((node) => node.id === "x")).toBe(false);
  });

  it("删除单节点并行分支后合并为串行并通过真实布局", async () => {
    const nodes: StDagNode[] = ["s", "a", "b", "t"].map((id) => ({
      id,
      width: 100,
      height: 40,
    }));
    const edges: StDagEdge[] = [
      { source: "s", target: "a" },
      { source: "s", target: "b" },
      { source: "a", target: "t" },
      { source: "b", target: "t" },
    ];
    const ref = createRef<StDagHandle>();
    const onLayoutStatus = vi.fn();
    const { container } = render(
      <StDag
        ref={ref}
        nodes={nodes}
        edges={edges}
        width={1200}
        height={800}
        onLayoutStatus={onLayoutStatus}
      />,
    );
    await waitFor(
      () =>
        expect(onLayoutStatus).toHaveBeenCalledWith(expect.objectContaining({ certified: true })),
      { timeout: 5000 },
    );

    let result: StDagEditResult | undefined;
    await act(async () => {
      result = await ref.current?.deleteNodes(["a"]);
    });
    expect(result?.ok).toBe(true);
    expect(ref.current?.getGraph().nodes.map((node) => node.id)).toEqual(["s", "b", "t"]);
    expect(ref.current?.getGraph().edges.map((edge) => `${edge.source}->${edge.target}`)).toEqual([
      "s->b",
      "b->t",
    ]);
    await waitFor(
      () =>
        expect(onLayoutStatus).toHaveBeenLastCalledWith(
          expect.objectContaining({ certified: true }),
        ),
      { timeout: 5000 },
    );
    expect(container.querySelector('[data-edge-id="s->b"]')).toBeTruthy();
    expect(container.querySelector('[data-edge-id="b->t"]')).toBeTruthy();
    expect(container.querySelector('[data-node-id="a"]')).toBeNull();
  });

  it("TB 方向使用原节点尺寸渲染", async () => {
    const graph = GRAPH;
    const onLayoutStatus = vi.fn();
    const { container } = render(
      <StDag
        nodes={graph.nodes}
        edges={graph.edges}
        direction="TB"
        width={1200}
        height={800}
        onLayoutStatus={onLayoutStatus}
      />,
    );

    await waitFor(() => expect(onLayoutStatus).toHaveBeenCalled(), { timeout: 5000 });
    expect(onLayoutStatus).toHaveBeenCalledWith(expect.objectContaining({ certified: true }));

    const start = container.querySelector<HTMLElement>('[data-node-id="Start"]');
    const end = container.querySelector<HTMLElement>('[data-node-id="End"]');
    expect(start?.style.width).toBe("160px");
    expect(start?.style.height).toBe("40px");
    expect(end?.style.width).toBe("160px");
    expect(end?.style.height).toBe("40px");
  });
});
