import { createRef } from "react";
import { fireEvent, render, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";
import { StDag } from "../index";
import type { StDagHandle, StDagMoveEvent, StDagNodeProps } from "../index";
import type { StDagLayoutInput, StDagLayoutResult } from "../types/layout.ts";
import type { StDagEdge, StDagNode } from "../types/st.ts";
import { AUTO_PAN_BOUNDS_MARGIN } from "../utils/auto-pan.ts";
import "../styles/style.css";

const NODE_WIDTH = 100;
const NODE_HEIGHT = 40;
const CANVAS_WIDTH = 480;
const CANVAS_HEIGHT = 360;
const NODE_Y = 160;
const ROUTE_Y = 180;

const nodes: StDagNode[] = ["s", "a", "b", "c", "d", "t"].map((id) => ({
  id,
  type: "card",
  data: {},
  width: NODE_WIDTH,
  height: NODE_HEIGHT,
}));

const edges: StDagEdge[] = [
  { source: "s", target: "a" },
  { source: "a", target: "b" },
  { source: "b", target: "c" },
  { source: "c", target: "d" },
  { source: "d", target: "t" },
];

// 横向拉长的固定布局：内容宽 1200，画布宽 480，右侧落点初始在屏幕外
const POSITIONS = new Map(
  ["s", "a", "b", "c", "d", "t"].map((id, index) => [id, { x: index * 220, y: NODE_Y }]),
);

function stretchedEngine(input: StDagLayoutInput): StDagLayoutResult {
  const positions = new Map(
    input.nodes.map((node) => [node.id, POSITIONS.get(node.id) ?? { x: 0, y: NODE_Y }]),
  );
  const routes = new Map(
    input.edges.map((edge) => {
      const source = positions.get(edge.source) ?? { x: 0, y: NODE_Y };
      const target = positions.get(edge.target) ?? { x: 0, y: NODE_Y };
      return [
        edge.id ?? `${edge.source}->${edge.target}`,
        [
          { x: source.x + NODE_WIDTH, y: ROUTE_Y },
          { x: target.x, y: ROUTE_Y },
        ],
      ];
    }),
  );
  return { positions, routes, status: { certified: true } };
}

function verticalEngine(input: StDagLayoutInput): StDagLayoutResult {
  const positions = new Map(
    input.nodes.map((node) => {
      const index = ["s", "a", "b", "c", "d", "t"].indexOf(node.id);
      return [node.id, { x: 160, y: Math.max(0, index) * 220 }];
    }),
  );
  const routes = new Map(
    input.edges.map((edge) => {
      const source = positions.get(edge.source) ?? { x: 160, y: 0 };
      const target = positions.get(edge.target) ?? { x: 160, y: 0 };
      return [
        edge.id ?? `${edge.source}->${edge.target}`,
        [
          { x: 180, y: source.y + NODE_HEIGHT },
          { x: 180, y: target.y },
        ],
      ];
    }),
  );
  return { positions, routes, status: { certified: true } };
}

function CardNode({ id }: StDagNodeProps) {
  return <span>{id}</span>;
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function getRoot(container: HTMLElement): HTMLElement {
  const root = container.querySelector<HTMLElement>('[data-testid="st-dag"]');
  if (!root) throw new Error("缺少画布根元素");
  return root;
}

async function beginDragAt(container: HTMLElement, clientX: number, clientY: number) {
  const node = container.querySelector<HTMLElement>('[data-node-id="a"]');
  if (!node) throw new Error("缺少节点 a");
  const rect = node.getBoundingClientRect();
  fireEvent.pointerDown(node, {
    pointerId: 1,
    button: 0,
    clientX: rect.left + rect.width / 2,
    clientY: rect.top + rect.height / 2,
  });
  fireEvent.pointerMove(window, { pointerId: 1, clientX, clientY });
  await waitFor(() => expect(container.querySelector("[data-st-move-preview]")).toBeTruthy());
  await waitFor(() =>
    expect(container.querySelectorAll("[data-st-drop-target]").length).toBeGreaterThan(0),
  );
}

describe("节点拖动边缘自动平移（真实浏览器）", () => {
  it("拖到右边缘持续平移、预览固定在指针下，离开边带即停", async () => {
    const ref = createRef<StDagHandle>();
    const { container } = render(
      <StDag
        ref={ref}
        defaultNodes={nodes}
        defaultEdges={edges}
        nodeTypes={{ card: CardNode }}
        layoutEngine={stretchedEngine}
        width={CANVAS_WIDTH}
        height={CANVAS_HEIGHT}
        movable
      />,
    );
    await waitFor(() => expect(container.querySelector('[data-node-id="a"]')).toBeTruthy());
    const rootRect = getRoot(container).getBoundingClientRect();
    expect(ref.current!.getViewport()).toEqual({ x: 0, y: 0, zoom: 1 });

    await beginDragAt(container, rootRect.left + 120, rootRect.top + ROUTE_Y);
    const pointerX = rootRect.right - 2;
    fireEvent.pointerMove(window, {
      pointerId: 1,
      clientX: pointerX,
      clientY: rootRect.top + ROUTE_Y,
    });

    await waitFor(() => expect(ref.current!.getViewport().x).toBeLessThan(-20), {
      timeout: 2000,
    });
    const moved = ref.current!.getViewport();
    expect(moved.y).toBe(0);
    expect(moved.zoom).toBe(1);

    // 指针不动，平移后预览的图坐标按 -viewport.x 变化，屏幕位置仍停在指针下
    await waitFor(() => {
      const vp = ref.current!.getViewport();
      const preview = container.querySelector<HTMLElement>("[data-st-move-preview]");
      expect(Number.parseFloat(preview?.style.left ?? "NaN")).toBeCloseTo(
        pointerX - rootRect.left - vp.x,
        1,
      );
      expect(Number.parseFloat(preview?.style.top ?? "NaN")).toBeCloseTo(ROUTE_Y, 1);
    });

    fireEvent.pointerMove(window, {
      pointerId: 1,
      clientX: rootRect.left + 120,
      clientY: rootRect.top + ROUTE_Y,
    });
    await sleep(80);
    const stopped = ref.current!.getViewport();
    await sleep(120);
    expect(ref.current!.getViewport()).toEqual(stopped);

    fireEvent.keyDown(window, { key: "Escape" });
    await waitFor(() => expect(container.querySelector("[data-st-move-preview]")).toBeNull());
  });

  it("平移到内容包围盒加余量处停止，内容较矮的轴向不移动", async () => {
    const ref = createRef<StDagHandle>();
    const { container } = render(
      <StDag
        ref={ref}
        defaultNodes={nodes}
        defaultEdges={edges}
        nodeTypes={{ card: CardNode }}
        layoutEngine={stretchedEngine}
        width={CANVAS_WIDTH}
        height={CANVAS_HEIGHT}
        movable
      />,
    );
    await waitFor(() => expect(container.querySelector('[data-node-id="a"]')).toBeTruthy());
    const rootRect = getRoot(container).getBoundingClientRect();
    await beginDragAt(container, rootRect.left + 120, rootRect.top + ROUTE_Y);
    const pointerX = rootRect.right - 2;
    const pointerY = rootRect.bottom - 2;
    fireEvent.pointerMove(window, { pointerId: 1, clientX: pointerX, clientY: pointerY });

    const expectedX = rootRect.width - AUTO_PAN_BOUNDS_MARGIN - 1200;
    await waitFor(
      () => {
        expect(ref.current!.getViewport().x).toBeCloseTo(expectedX, 1);
        expect(ref.current!.getViewport().y).toBe(0);
      },
      { timeout: 4000 },
    );

    const atBound = ref.current!.getViewport();
    const preview = container.querySelector<HTMLElement>("[data-st-move-preview]");
    expect(Number.parseFloat(preview?.style.left ?? "NaN")).toBeCloseTo(
      pointerX - rootRect.left - atBound.x,
      1,
    );
    expect(Number.parseFloat(preview?.style.top ?? "NaN")).toBeCloseTo(pointerY - rootRect.top, 1);

    fireEvent.pointerMove(window, { pointerId: 1, clientX: pointerX, clientY: pointerY });
    await sleep(120);
    expect(ref.current!.getViewport()).toEqual(atBound);
    fireEvent.keyDown(window, { key: "Escape" });
  });

  it("屏幕外落点随平移进入并高亮，松手提交移动后停止平移", async () => {
    const ref = createRef<StDagHandle>();
    const onMove = vi.fn<(event: StDagMoveEvent) => void>();
    const { container } = render(
      <StDag
        ref={ref}
        defaultNodes={nodes}
        defaultEdges={edges}
        nodeTypes={{ card: CardNode }}
        layoutEngine={stretchedEngine}
        width={CANVAS_WIDTH}
        height={CANVAS_HEIGHT}
        movable
        autoPanSpeed={120}
        onMove={onMove}
      />,
    );
    await waitFor(() => expect(container.querySelector('[data-node-id="a"]')).toBeTruthy());
    const rootRect = getRoot(container).getBoundingClientRect();
    await beginDragAt(container, rootRect.left + 120, rootRect.top + ROUTE_Y);

    const targets = Array.from(container.querySelectorAll<HTMLElement>("[data-st-drop-target]"));
    const offscreen = targets.find(
      (target) => rootRect.left + Number.parseFloat(target.style.left) > rootRect.right + 20,
    );
    if (!offscreen) throw new Error("缺少屏幕外落点");
    const key = offscreen.dataset.stDropTarget!;
    expect(Number.parseFloat(offscreen.style.top)).toBe(ROUTE_Y);

    fireEvent.pointerMove(window, {
      pointerId: 1,
      clientX: rootRect.right - 2,
      clientY: rootRect.top + ROUTE_Y,
    });

    await waitFor(
      () => {
        const active = container.querySelector<HTMLElement>(`[data-st-drop-target="${key}"]`);
        expect(active?.getAttribute("data-active")).toBe("true");
      },
      { timeout: 4000 },
    );
    expect(ref.current!.getViewport().x).toBeLessThan(-60);

    fireEvent.pointerUp(window, { pointerId: 1 });
    await waitFor(() => expect(onMove).toHaveBeenCalledTimes(1));
    const moveEvent = onMove.mock.calls[0][0];
    expect(moveEvent).toMatchObject({ nodeId: "a", site: { key } });
    expect(moveEvent.result.ok).toBe(true);

    const afterDrop = ref.current!.getViewport();
    await sleep(120);
    expect(ref.current!.getViewport()).toEqual(afterDrop);
  });

  it("垂直方向有可平移内容时，拖到下边缘可垂直平移", async () => {
    const ref = createRef<StDagHandle>();
    const { container } = render(
      <StDag
        ref={ref}
        defaultNodes={nodes}
        defaultEdges={edges}
        nodeTypes={{ card: CardNode }}
        layoutEngine={verticalEngine}
        width={CANVAS_WIDTH}
        height={CANVAS_HEIGHT}
        movable
      />,
    );
    await waitFor(() => expect(container.querySelector('[data-node-id="a"]')).toBeTruthy());
    const rootRect = getRoot(container).getBoundingClientRect();
    await beginDragAt(container, rootRect.left + 240, rootRect.top + ROUTE_Y);
    fireEvent.pointerMove(window, {
      pointerId: 1,
      clientX: rootRect.left + 240,
      clientY: rootRect.bottom - 2,
    });
    const expectedY = rootRect.height - AUTO_PAN_BOUNDS_MARGIN - 1140;
    await waitFor(
      () => {
        expect(ref.current!.getViewport().y).toBeCloseTo(expectedY, 1);
        expect(ref.current!.getViewport().x).toBe(0);
      },
      { timeout: 3000 },
    );
    fireEvent.keyDown(window, { key: "Escape" });
  });

  it("内置 TB 布局内容高于视口时，拖到下边缘可垂直平移", async () => {
    const ref = createRef<StDagHandle>();
    const { container } = render(
      <StDag
        ref={ref}
        defaultNodes={nodes}
        defaultEdges={edges}
        nodeTypes={{ card: CardNode }}
        direction="TB"
        width={CANVAS_WIDTH}
        height={CANVAS_HEIGHT}
        movable
      />,
    );
    await waitFor(() => expect(container.querySelector('[data-node-id="a"]')).toBeTruthy());
    const rootRect = getRoot(container).getBoundingClientRect();
    await beginDragAt(container, rootRect.left + CANVAS_WIDTH / 2, rootRect.top + ROUTE_Y);
    fireEvent.pointerMove(window, {
      pointerId: 1,
      clientX: rootRect.left + CANVAS_WIDTH / 2,
      clientY: rootRect.bottom - 2,
    });
    await waitFor(() => expect(ref.current!.getViewport().y).toBeLessThan(-20), {
      timeout: 2000,
    });
    fireEvent.keyDown(window, { key: "Escape" });
  });

  it("autoPanOnNodeMove=false 不平移", async () => {
    const ref = createRef<StDagHandle>();
    const { container } = render(
      <StDag
        ref={ref}
        defaultNodes={nodes}
        defaultEdges={edges}
        nodeTypes={{ card: CardNode }}
        layoutEngine={stretchedEngine}
        width={CANVAS_WIDTH}
        height={CANVAS_HEIGHT}
        movable
        autoPanOnNodeMove={false}
      />,
    );
    await waitFor(() => expect(container.querySelector('[data-node-id="a"]')).toBeTruthy());
    const rootRect = getRoot(container).getBoundingClientRect();
    await beginDragAt(container, rootRect.left + 120, rootRect.top + ROUTE_Y);
    fireEvent.pointerMove(window, {
      pointerId: 1,
      clientX: rootRect.right - 2,
      clientY: rootRect.top + ROUTE_Y,
    });
    await sleep(160);
    expect(ref.current!.getViewport()).toEqual({ x: 0, y: 0, zoom: 1 });
    fireEvent.keyDown(window, { key: "Escape" });
  });

  it("autoPanSpeed 非法值回退默认速度，仍正常平移", async () => {
    const ref = createRef<StDagHandle>();
    const { container } = render(
      <StDag
        ref={ref}
        defaultNodes={nodes}
        defaultEdges={edges}
        nodeTypes={{ card: CardNode }}
        layoutEngine={stretchedEngine}
        width={CANVAS_WIDTH}
        height={CANVAS_HEIGHT}
        movable
        autoPanSpeed={0}
      />,
    );
    await waitFor(() => expect(container.querySelector('[data-node-id="a"]')).toBeTruthy());
    const rootRect = getRoot(container).getBoundingClientRect();
    await beginDragAt(container, rootRect.left + 120, rootRect.top + ROUTE_Y);
    fireEvent.pointerMove(window, {
      pointerId: 1,
      clientX: rootRect.right - 2,
      clientY: rootRect.top + ROUTE_Y,
    });
    await waitFor(() => expect(ref.current!.getViewport().x).toBeLessThan(-20), {
      timeout: 2000,
    });
    fireEvent.keyDown(window, { key: "Escape" });
  });

  it("Escape 与窗口失焦停止平移，再次移动指针可恢复", async () => {
    const ref = createRef<StDagHandle>();
    const { container } = render(
      <StDag
        ref={ref}
        defaultNodes={nodes}
        defaultEdges={edges}
        nodeTypes={{ card: CardNode }}
        layoutEngine={stretchedEngine}
        width={CANVAS_WIDTH}
        height={CANVAS_HEIGHT}
        movable
      />,
    );
    await waitFor(() => expect(container.querySelector('[data-node-id="a"]')).toBeTruthy());
    const rootRect = getRoot(container).getBoundingClientRect();
    await beginDragAt(container, rootRect.left + 120, rootRect.top + ROUTE_Y);
    const edgeX = rootRect.right - 2;
    const edgeY = rootRect.top + ROUTE_Y;
    fireEvent.pointerMove(window, { pointerId: 1, clientX: edgeX, clientY: edgeY });
    await waitFor(() => expect(ref.current!.getViewport().x).toBeLessThan(-20), {
      timeout: 2000,
    });

    fireEvent.blur(window);
    await sleep(80);
    const blurred = ref.current!.getViewport();
    await sleep(120);
    expect(ref.current!.getViewport()).toEqual(blurred);
    expect(container.querySelector("[data-st-move-preview]")).toBeTruthy();

    fireEvent.pointerMove(window, { pointerId: 1, clientX: edgeX, clientY: edgeY });
    await waitFor(() => expect(ref.current!.getViewport().x).toBeLessThan(blurred.x - 20), {
      timeout: 2000,
    });

    fireEvent.keyDown(window, { key: "Escape" });
    await waitFor(() => expect(container.querySelector("[data-st-move-preview]")).toBeNull());
    const cancelled = ref.current!.getViewport();
    await sleep(120);
    expect(ref.current!.getViewport()).toEqual(cancelled);
  });
});
