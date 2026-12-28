import { createRef } from "react";
import { act, fireEvent, render, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";
import type { LayoutInput, LayoutResult } from "../../types/layout.ts";
import type { Edge, Node, PlanarityChecker } from "../../types/st.ts";
import type { StDagHandle } from "../../types/canvas.ts";
import StDag from "../StDag.tsx";

const alwaysPlanar: PlanarityChecker = { test: () => ({ planar: true }) };

const nodes: Node[] = [
  { id: "s", width: 100, height: 40 },
  { id: "a", width: 100, height: 40 },
  { id: "t", width: 100, height: 40 },
];
const edges: Edge[] = [
  { source: "s", target: "a" },
  { source: "a", target: "t" },
];

function makeEngine() {
  return vi.fn((input: LayoutInput): LayoutResult => ({
    positions: new Map(input.nodes.map((node, index) => [node.id, { x: index * 200, y: 0 }])),
    routes: new Map(
      input.edges.map((edge) => [
        edge.id ?? `${edge.source}->${edge.target}`,
        [
          { x: 100, y: 20 },
          { x: 200, y: 20 },
        ],
      ]),
    ),
    status: { certified: true },
  }));
}

describe("container 分层容器", () => {
  it("按 ZoomLayer -> PanLayer -> Viewport 嵌套渲染，并把 transform 写入 viewport DOM", async () => {
    const ref = createRef<StDagHandle>();
    const { container } = render(
      <StDag
        ref={ref}
        nodes={nodes}
        edges={edges}
        layoutEngine={makeEngine()}
        planarity={alwaysPlanar}
        width={800}
        height={400}
      />,
    );
    await waitFor(() => expect(container.querySelector('[data-edge-id="s->a"]')).toBeTruthy());

    const zoomPane = container.querySelector<HTMLElement>(".st__zoom")!;
    const pane = zoomPane.querySelector<HTMLElement>(":scope > .st__pane")!;
    const viewport = pane.querySelector<HTMLElement>(":scope > .st__viewport")!;
    expect(zoomPane).toBeTruthy();
    expect(pane).toBeTruthy();
    expect(viewport).toBeTruthy();
    expect(viewport.querySelector(".st__edges")).toBeTruthy();
    expect(viewport.querySelector(".st__nodes")).toBeTruthy();
    expect(viewport.querySelector("[data-st-viewport-portal]")).toBeTruthy();

    act(() => ref.current?.zoomIn());
    const zoomed = ref.current!.getViewport();
    expect(viewport.style.transform).toBe(
      `translate(${zoomed.x}px, ${zoomed.y}px) scale(${zoomed.zoom})`,
    );
  });

  it("ZoomLayer 承载滚轮缩放，PanLayer 承载空白拖拽平移与点击清除选中", async () => {
    const ref = createRef<StDagHandle>();
    const { container } = render(
      <StDag
        ref={ref}
        defaultNodes={nodes}
        defaultEdges={edges}
        layoutEngine={makeEngine()}
        planarity={alwaysPlanar}
        width={800}
        height={400}
      />,
    );
    await waitFor(() => expect(container.querySelector('[data-node-id="s"]')).toBeTruthy());
    const zoomPane = container.querySelector<HTMLElement>(".st__zoom")!;
    const pane = zoomPane.querySelector<HTMLElement>(".st__pane")!;

    // 空白区域拖拽平移（不触发节点拖拽）
    const before = ref.current!.getViewport();
    fireEvent.pointerDown(pane, { pointerId: 1, button: 0, clientX: 100, clientY: 100 });
    fireEvent.pointerMove(pane, { pointerId: 1, clientX: 140, clientY: 130 });
    fireEvent.pointerUp(pane, { pointerId: 1 });
    const after = ref.current!.getViewport();
    expect(after.x).toBeCloseTo(before.x + 40, 5);
    expect(after.y).toBeCloseTo(before.y + 30, 5);
    expect(container.querySelector(".st-dag")?.getAttribute("data-panning")).toBe("false");

    // 滚轮缩放
    fireEvent.wheel(pane, { deltaY: -120 });
    expect(ref.current!.getViewport().zoom).toBeGreaterThan(1);

    // 选中节点后点击 Pane 空白清除
    const node = container.querySelector<HTMLElement>('[data-node-id="s"]')!;
    fireEvent.click(node);
    await waitFor(() => expect(node.getAttribute("data-selected")).toBe("true"));
    fireEvent.click(pane);
    await waitFor(() => expect(node.getAttribute("data-selected")).toBe("false"));
  });
});
