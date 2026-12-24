import { fireEvent, render, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";
import StDag from "../StDag.tsx";
import type { StDagMoveEvent, StDagNodeProps } from "../../types/canvas.ts";
import type { StDagLayoutInput, StDagLayoutResult } from "../../types/layout.ts";
import type { PlanarityChecker, StDagEdge, StDagNode } from "../../types/st.ts";

const alwaysPlanar: PlanarityChecker = { test: () => ({ planar: true }) };

const POSITIONS: Record<string, { x: number; y: number }> = {
  s: { x: 0, y: 0 },
  a: { x: 200, y: 0 },
  b: { x: 400, y: 0 },
  t: { x: 600, y: 0 },
};

function makeEngine() {
  return vi.fn((input: StDagLayoutInput): StDagLayoutResult => {
    const positions = new Map(
      input.nodes.map((node) => [node.id, POSITIONS[node.id] ?? { x: 0, y: 0 }]),
    );
    const routes = new Map(
      input.edges.map((edge, index) => {
        const source = POSITIONS[edge.source] ?? { x: 0, y: 0 };
        const target = POSITIONS[edge.target] ?? { x: 0, y: 0 };
        const y = 20 + index * 80;
        return [
          edge.id ?? `${edge.source}->${edge.target}`,
          [
            { x: source.x + 100, y },
            { x: target.x, y },
          ],
        ];
      }),
    );
    return { positions, routes, status: { certified: true } };
  });
}

function CardNode({ id }: StDagNodeProps) {
  return <span>{id}</span>;
}

const nodes: StDagNode[] = ["s", "a", "b", "t"].map((id) => ({
  id,
  type: "card",
  data: {},
  width: 100,
  height: 40,
}));

const edges: StDagEdge[] = [
  { source: "s", target: "a" },
  { source: "a", target: "b" },
  { source: "b", target: "t" },
];

function startNodeMove(nodeId: string, clientX = 10, clientY = 20) {
  const wrapper = document.querySelector<HTMLElement>(`[data-node-id="${nodeId}"]`);
  if (!wrapper) throw new Error(`缺少节点 ${nodeId}`);
  fireEvent.pointerDown(wrapper, { pointerId: 1, button: 0, clientX, clientY });
  fireEvent.pointerMove(window, { pointerId: 1, clientX: clientX + 20, clientY });
  return wrapper;
}

function placePointerAtSite(key: string) {
  const target = document.querySelector<HTMLElement>(`[data-st-drop-target="${key}"]`);
  if (!target) throw new Error(`缺少落点 ${key}`);
  fireEvent.pointerMove(window, {
    pointerId: 1,
    clientX: Number.parseFloat(target.style.left),
    clientY: Number.parseFloat(target.style.top),
  });
}

describe("画布内置节点移动", () => {
  it("拖拽节点时无需挂载附加组件即显示移动目标，落到目标后提交移动事务并回调", async () => {
    const onMove = vi.fn<(event: StDagMoveEvent) => void>();
    const onGraphChange = vi.fn();
    const { container } = render(
      <StDag
        defaultNodes={nodes}
        defaultEdges={edges}
        nodeTypes={{ card: CardNode }}
        layoutEngine={makeEngine()}
        planarity={alwaysPlanar}
        width={800}
        height={400}
        movable
        onMove={onMove}
        onGraphChange={onGraphChange}
      />,
    );
    await waitFor(() => expect(container.querySelector('[data-edge-id="b->t"]')).toBeTruthy());

    startNodeMove("a");
    await waitFor(() => expect(container.querySelector("[data-st-drop-target]")).toBeTruthy());
    const targets = Array.from(container.querySelectorAll<HTMLElement>("[data-st-drop-target]"));
    expect(targets.length).toBeGreaterThan(0);
    for (const target of targets) {
      expect(target.getAttribute("data-mode")).toBe("move");
      expect(target.getAttribute("data-active")).toBe("false");
    }
    const preview = container.querySelector<HTMLElement>("[data-st-move-preview]");
    expect(preview).toBeTruthy();
    expect(preview?.getAttribute("data-over-target")).toBe("false");
    expect(preview?.querySelector(".st__move-preview-default")).toBeTruthy();

    const target = targets[0];
    const key = target.getAttribute("data-st-drop-target") ?? "";
    placePointerAtSite(key);
    await waitFor(() => {
      const active = container.querySelector<HTMLElement>(`[data-st-drop-target="${key}"]`);
      expect(active?.getAttribute("data-active")).toBe("true");
    });
    expect(preview?.getAttribute("data-over-target")).toBe("true");

    fireEvent.pointerUp(window, { pointerId: 1 });
    await waitFor(() => expect(container.querySelector("[data-st-move-preview]")).toBeNull());
    expect(container.querySelector("[data-st-drop-target]")).toBeNull();
    await waitFor(() => expect(onMove).toHaveBeenCalledTimes(1));
    const moveEvent = onMove.mock.calls[0][0];
    expect(moveEvent).toMatchObject({
      nodeId: "a",
      site: { key },
    });
    expect(moveEvent.result.ok).toBe(true);
    if (moveEvent.result.ok) {
      expect(onGraphChange).toHaveBeenCalledWith(moveEvent.result.graph);
      const pairs = moveEvent.result.graph.edges.map((e) => `${e.source}->${e.target}`);
      expect(pairs).toContain("s->b");
    }
  });

  it("pointermove 不越过阈值不启动拖拽；Escape 取消拖拽且不提交编辑", async () => {
    const onMove = vi.fn();
    render(
      <StDag
        defaultNodes={nodes}
        defaultEdges={edges}
        nodeTypes={{ card: CardNode }}
        layoutEngine={makeEngine()}
        planarity={alwaysPlanar}
        width={800}
        height={400}
        movable
        onMove={onMove}
      />,
    );
    await waitFor(() => expect(document.querySelector('[data-edge-id="b->t"]')).toBeTruthy());

    const wrapper = document.querySelector<HTMLElement>('[data-node-id="a"]');
    if (!wrapper) throw new Error("缺少节点 a");
    fireEvent.pointerDown(wrapper, { pointerId: 1, button: 0, clientX: 10, clientY: 20 });
    fireEvent.pointerMove(window, { pointerId: 1, clientX: 12, clientY: 20 });
    expect(document.querySelector("[data-st-move-preview]")).toBeNull();
    expect(document.querySelector("[data-st-drop-target]")).toBeNull();
    fireEvent.pointerUp(window, { pointerId: 1 });

    startNodeMove("a");
    await waitFor(() => expect(document.querySelector("[data-st-move-preview]")).toBeTruthy());
    fireEvent.keyDown(window, { key: "Escape" });
    await waitFor(() => expect(document.querySelector("[data-st-move-preview]")).toBeNull());
    expect(document.querySelector("[data-st-drop-target]")).toBeNull();
    fireEvent.pointerUp(window, { pointerId: 1 });
    expect(onMove).not.toHaveBeenCalled();
  });
  it("movePreview=false 时关闭预览但保留拖拽与移动落点", async () => {
    const { container } = render(
      <StDag
        defaultNodes={nodes}
        defaultEdges={edges}
        nodeTypes={{ card: CardNode }}
        layoutEngine={makeEngine()}
        planarity={alwaysPlanar}
        width={800}
        height={400}
        movable
        movePreview={false}
      />,
    );
    await waitFor(() => expect(container.querySelector('[data-edge-id="b->t"]')).toBeTruthy());
    startNodeMove("a");
    await waitFor(() => expect(container.querySelector("[data-st-drop-target]")).toBeTruthy());
    expect(container.querySelector("[data-st-move-preview]")).toBeNull();
    fireEvent.keyDown(window, { key: "Escape" });
    await waitFor(() => expect(container.querySelector("[data-st-drop-target]")).toBeNull());
  });
});
