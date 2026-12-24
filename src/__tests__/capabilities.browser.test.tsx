import { createRef } from "react";
import { act, fireEvent, render, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";
import StDag from "../container/StDag.tsx";
import type { StDagHandle } from "../types/canvas.ts";
import type { PlanarityChecker, StDagEdge, StDagNode } from "../types/st.ts";
import "../styles/style.css";

const alwaysPlanar: PlanarityChecker = { test: () => ({ planar: true }) };
const nodes: StDagNode[] = ["s", "a", "b", "t"].map((id) => ({ id, width: 80, height: 40 }));
const edges: StDagEdge[] = [
  { source: "s", target: "a" },
  { source: "s", target: "b" },
  { source: "a", target: "t" },
  { source: "b", target: "t" },
];

function rect(container: HTMLElement, id: string): DOMRect {
  const el = container.querySelector<HTMLElement>(`[data-node-id="${id}"]`);
  if (!el) throw new Error(`缺少节点 ${id}`);
  return el.getBoundingClientRect();
}

describe("画布能力（真实浏览器）", () => {
  it("点击节点选中，再点画布空白取消选中", async () => {
    const { container } = render(
      <StDag nodes={nodes} edges={edges} planarity={alwaysPlanar} width={800} height={400} />,
    );
    await waitFor(() => expect(container.querySelector('[data-node-id="t"]')).toBeTruthy());
    const a = container.querySelector('[data-node-id="a"]')!;
    fireEvent.click(a);
    expect(a.getAttribute("data-selected")).toBe("true");
    fireEvent.click(container.querySelector(".st-dag")!);
    expect(a.getAttribute("data-selected")).toBe("false");
  });

  it("通过 ref 删除/插入节点后真实布局更新", async () => {
    const ref = createRef<StDagHandle>();
    const { container } = render(
      <StDag
        ref={ref}
        nodes={nodes}
        edges={edges}
        planarity={alwaysPlanar}
        width={900}
        height={500}
      />,
    );
    await waitFor(() => expect(container.querySelector('[data-node-id="t"]')).toBeTruthy());

    await act(async () => {
      await ref.current?.deleteNodes(["a"]);
    });
    await waitFor(() => expect(container.querySelector('[data-node-id="a"]')).toBeNull());
    // b 仍在 s 和 t 之间
    expect(rect(container, "b").left).toBeGreaterThan(rect(container, "s").left);
    expect(rect(container, "t").left).toBeGreaterThan(rect(container, "b").left);

    await act(async () => {
      await ref.current?.insertNodeAfterNode("b", { id: "c", width: 80, height: 40 });
    });
    await waitFor(() => expect(container.querySelector('[data-node-id="c"]')).toBeTruthy());
    expect(rect(container, "c").left).toBeGreaterThan(rect(container, "b").left);
    expect(rect(container, "t").left).toBeGreaterThan(rect(container, "c").left);
  });

  it("direction/rankGap 变化会改变真实几何", async () => {
    const base = { nodes, edges, planarity: alwaysPlanar, width: 900, height: 500 };
    const view = render(<StDag {...base} direction="LR" rankGap={120} nodeGap={16} />);
    await waitFor(() => expect(view.container.querySelector('[data-node-id="t"]')).toBeTruthy());
    const lrGap = rect(view.container, "t").left - rect(view.container, "s").left;

    view.rerender(<StDag {...base} direction="TB" rankGap={120} nodeGap={16} />);
    await waitFor(() =>
      expect(rect(view.container, "t").top).toBeGreaterThan(rect(view.container, "s").top),
    );
    expect(Math.abs(rect(view.container, "s").left - rect(view.container, "t").left)).toBeLessThan(
      40,
    );

    view.rerender(<StDag {...base} direction="LR" rankGap={220} nodeGap={16} />);
    await waitFor(() =>
      expect(rect(view.container, "t").left - rect(view.container, "s").left).toBeGreaterThan(
        lrGap + 50,
      ),
    );
  });

  it("hover 边时该边提升绘制顺序", async () => {
    const { container } = render(
      <StDag nodes={nodes} edges={edges} planarity={alwaysPlanar} width={800} height={400} />,
    );
    await waitFor(() => expect(container.querySelector('[data-edge-id="s->b"]')).toBeTruthy());
    const ids = () =>
      Array.from(container.querySelectorAll("[data-edge-id]")).map((el) =>
        el.getAttribute("data-edge-id"),
      );
    const before = ids();
    const edgeAPath = container.querySelector('[data-edge-id="s->a"] path')!;
    fireEvent.pointerOver(edgeAPath);
    await waitFor(() => expect(ids().at(-1)).toBe("s->a"));
    fireEvent.pointerOut(edgeAPath, { relatedTarget: container.ownerDocument.body });
    await waitFor(() => expect(ids()).toEqual(before));
  });

  it("ref 视口能力可用（fitView/zoomIn/zoomOut/getViewport）", async () => {
    const ref = createRef<StDagHandle>();
    const { container } = render(
      <StDag
        ref={ref}
        nodes={nodes}
        edges={edges}
        planarity={alwaysPlanar}
        width={800}
        height={400}
      />,
    );
    await waitFor(() => expect(container.querySelector('[data-node-id="t"]')).toBeTruthy());
    await act(async () => {
      ref.current?.fitView();
    });
    const vp1 = ref.current!.getViewport();
    expect(vp1.zoom).toBeGreaterThan(0);
    await act(async () => {
      ref.current?.zoomIn();
    });
    expect(ref.current!.getViewport().zoom).toBeGreaterThan(vp1.zoom);
    const z2 = ref.current!.getViewport().zoom;
    await act(async () => {
      ref.current?.zoomOut();
    });
    expect(ref.current!.getViewport().zoom).toBeLessThan(z2);
  });
});
