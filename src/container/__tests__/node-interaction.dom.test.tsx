import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";
import NodeDragHandle from "../../components/Nodes/NodeDragHandle.tsx";
import type { StDagNodeProps } from "../../types/canvas.ts";
import type { StDagLayoutInput, StDagLayoutResult } from "../../types/layout.ts";
import type { PlanarityChecker, StDagEdge, StDagNode } from "../../types/st.ts";
import StDag from "../StDag.tsx";

const alwaysPlanar: PlanarityChecker = { test: () => ({ planar: true }) };

function makeEngine() {
  return vi.fn((input: StDagLayoutInput): StDagLayoutResult => {
    const positions = new Map(
      input.nodes.map((node, index) => [node.id, { x: index * 200, y: 0 }]),
    );
    const routes = new Map(
      input.edges.map((edge) => [
        edge.id ?? `${edge.source}->${edge.target}`,
        [
          { x: 0, y: 20 },
          { x: 100, y: 20 },
        ],
      ]),
    );
    return { positions, routes, status: { certified: true } };
  });
}

const nodes: StDagNode[] = [
  { id: "s", type: "card", data: { label: "起点" }, width: 120, height: 48 },
  { id: "a", type: "card", data: { label: "中间" }, width: 120, height: 48 },
  { id: "t", type: "card", data: { label: "终点" }, width: 120, height: 48 },
];

const edges: StDagEdge[] = [
  { source: "s", target: "a" },
  { source: "a", target: "t" },
];

function makeCardNode(onInnerClick: () => void) {
  return function CardNode({ id, data, movable, moveSource }: StDagNodeProps) {
    const label = typeof data.label === "string" ? data.label : id;
    return (
      <div>
        <span data-testid={`label-${id}`}>{label}</span>
        {moveSource === "handle" && <NodeDragHandle nodeId={id} disabled={!movable} />}
        <button type="button" data-testid={`inner-button-${id}`} onClick={onInnerClick}>
          操作
        </button>
        <span data-testid={`no-select-${id}`} data-st-no-select>
          禁选
        </span>
        <span data-testid={`no-drag-${id}`} data-st-no-drag>
          禁拖
        </span>
        <span data-testid={`nested-drag-${id}`} draggable="true">
          嵌套拖拽
        </span>
        <input aria-label={`输入-${id}`} />
      </div>
    );
  };
}

async function renderDag(
  options: {
    movable?: boolean | ((node: StDagNode) => boolean);
    nodes?: StDagNode[];
    moveSource?: "node" | "handle";
    onSelectionChange?: (id: string | null) => void;
    onInnerClick?: () => void;
  } = {},
) {
  const CardNode = makeCardNode(options.onInnerClick ?? vi.fn());
  const view = render(
    <StDag
      nodes={options.nodes ?? nodes}
      edges={edges}
      nodeTypes={{ card: CardNode }}
      movable={options.movable}
      moveSource={options.moveSource}
      layoutEngine={makeEngine()}
      planarity={alwaysPlanar}
      width={800}
      height={400}
      onSelectionChange={options.onSelectionChange}
    />,
  );
  await waitFor(() => expect(view.container.querySelector('[data-edge-id="a->t"]')).toBeTruthy());
  return view;
}

describe("节点点击、拖拽与内部交互协调", () => {
  it("NodeWrapper 不承担 button 语义；点击节点表面选中，内部控件不选中也不清空选中", async () => {
    const onSelectionChange = vi.fn();
    const onInnerClick = vi.fn();
    const { container } = await renderDag({
      onSelectionChange,
      onInnerClick,
      moveSource: "handle",
    });
    const wrapper = container.querySelector<HTMLElement>('[data-node-id="a"]');
    if (!wrapper) throw new Error("缺少节点 a");

    expect(wrapper.getAttribute("role")).toBeNull();
    expect(wrapper.getAttribute("tabindex")).toBeNull();
    expect(wrapper.getAttribute("aria-hidden")).toBeNull();

    fireEvent.click(screen.getByTestId("label-a"));
    await waitFor(() => expect(wrapper.getAttribute("data-selected")).toBe("true"));
    expect(onSelectionChange).toHaveBeenLastCalledWith("a");

    fireEvent.click(screen.getByTestId("inner-button-a"));
    expect(onInnerClick).toHaveBeenCalledTimes(1);
    expect(wrapper.getAttribute("data-selected")).toBe("true");
    expect(onSelectionChange).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByTestId("no-select-a"));
    expect(wrapper.getAttribute("data-selected")).toBe("true");
    expect(onSelectionChange).toHaveBeenCalledTimes(1);

    const handle = wrapper.querySelector<HTMLElement>(".st__node-drag-handle");
    if (!handle) throw new Error("缺少拖拽抓手");
    fireEvent.click(handle);
    expect(wrapper.getAttribute("data-selected")).toBe("true");
    expect(onSelectionChange).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByTestId("st-dag"));
    await waitFor(() => expect(wrapper.getAttribute("data-selected")).toBe("false"));
    expect(onSelectionChange).toHaveBeenLastCalledWith(null);

    fireEvent.click(screen.getByTestId("inner-button-a"));
    expect(onInnerClick).toHaveBeenCalledTimes(2);
    expect(wrapper.getAttribute("data-selected")).toBe("false");
    expect(onSelectionChange).toHaveBeenCalledTimes(2);

    fireEvent.keyDown(wrapper, { key: "Enter" });
    expect(wrapper.getAttribute("data-selected")).toBe("false");
  });

  it("moveSource=node 由 wrapper 在指针移动后启动拖拽，内部控件与禁拖区不触发", async () => {
    const onInnerClick = vi.fn();
    const { container } = await renderDag({
      movable: true,
      moveSource: "node",
      onInnerClick,
    });
    const wrapper = container.querySelector<HTMLElement>('[data-node-id="a"]');
    if (!wrapper) throw new Error("缺少节点 a");

    expect(wrapper.getAttribute("role")).toBeNull();
    expect(wrapper.getAttribute("draggable")).toBeNull();
    expect(wrapper.getAttribute("data-draggable")).toBe("true");
    expect(wrapper.querySelector(".st__node-drag-handle")).toBeNull();

    fireEvent.pointerDown(wrapper, { pointerId: 1, button: 0, clientX: 10, clientY: 20 });
    expect(container.querySelector("[data-st-move-preview]")).toBeNull();
    fireEvent.pointerMove(window, { pointerId: 1, clientX: 30, clientY: 20 });
    await waitFor(() => expect(container.querySelector("[data-st-move-preview]")).toBeTruthy());
    expect(wrapper.getAttribute("data-selected")).toBe("false");

    // 拖拽结束后的 click 不误选中节点
    fireEvent.pointerUp(window, { pointerId: 1 });
    await waitFor(() => expect(container.querySelector("[data-st-move-preview]")).toBeNull());
    fireEvent.click(wrapper);
    expect(wrapper.getAttribute("data-selected")).toBe("false");

    const blockedTargets: Array<[HTMLElement, number]> = [
      [screen.getByTestId("inner-button-a"), 2],
      [screen.getByTestId("no-drag-a"), 3],
      [screen.getByTestId("nested-drag-a"), 4],
    ];
    for (const [target, pointerId] of blockedTargets) {
      fireEvent.pointerDown(target, { pointerId, button: 0, clientX: 10, clientY: 20 });
      fireEvent.pointerMove(window, { pointerId, clientX: 40, clientY: 20 });
      expect(container.querySelector("[data-st-move-preview]")).toBeNull();
      fireEvent.pointerUp(window, { pointerId });
    }
    fireEvent.click(screen.getByTestId("inner-button-a"));
    expect(onInnerClick).toHaveBeenCalledTimes(1);

    // 未超过阈值的按压仍按点击处理
    fireEvent.pointerDown(wrapper, { pointerId: 5, button: 0, clientX: 10, clientY: 20 });
    fireEvent.pointerMove(window, { pointerId: 5, clientX: 12, clientY: 20 });
    fireEvent.pointerUp(window, { pointerId: 5 });
    fireEvent.click(wrapper);
    await waitFor(() => expect(wrapper.getAttribute("data-selected")).toBe("true"));
  });

  it("moveSource=handle 仅抓手可拖，策略禁止移动时抓手禁用", async () => {
    const { container } = await renderDag({ movable: true, moveSource: "handle" });
    const wrapper = container.querySelector<HTMLElement>('[data-node-id="a"]');
    const sourceWrapper = container.querySelector<HTMLElement>('[data-node-id="s"]');
    if (!wrapper || !sourceWrapper) throw new Error("缺少节点");
    const handle = wrapper.querySelector<HTMLElement>(".st__node-drag-handle");
    const sourceHandle = sourceWrapper.querySelector<HTMLElement>(".st__node-drag-handle");
    if (!handle || !sourceHandle) throw new Error("缺少拖拽抓手");

    expect(wrapper.getAttribute("draggable")).toBeNull();
    expect(wrapper.getAttribute("data-draggable")).toBe("false");
    expect(handle.hasAttribute("data-st-drag-handle")).toBe(true);
    expect(handle.getAttribute("data-disabled")).toBe("false");
    expect(sourceWrapper.getAttribute("draggable")).toBeNull();
    expect(sourceWrapper.getAttribute("data-draggable")).toBe("false");
    expect(sourceHandle.getAttribute("data-disabled")).toBe("true");

    fireEvent.pointerDown(handle, { pointerId: 1, button: 0, clientX: 100, clientY: 50 });
    fireEvent.pointerMove(window, { pointerId: 1, clientX: 130, clientY: 50 });
    await waitFor(() => expect(container.querySelector("[data-st-move-preview]")).toBeTruthy());
    const preview = container.querySelector<HTMLElement>("[data-st-move-preview]");
    expect(preview?.style.getPropertyValue("--st-move-preview-width")).toBe("120px");
    fireEvent.pointerUp(window, { pointerId: 1 });
    await waitFor(() => expect(container.querySelector("[data-st-move-preview]")).toBeNull());

    // 整节点按下不触发抓手模式拖拽
    fireEvent.pointerDown(wrapper, { pointerId: 2, button: 0, clientX: 100, clientY: 50 });
    fireEvent.pointerMove(window, { pointerId: 2, clientX: 130, clientY: 50 });
    expect(container.querySelector("[data-st-move-preview]")).toBeNull();
    fireEvent.pointerUp(window, { pointerId: 2 });

    // 禁用的源节点抓手不启动拖拽
    fireEvent.pointerDown(sourceHandle, { pointerId: 3, button: 0, clientX: 10, clientY: 20 });
    fireEvent.pointerMove(window, { pointerId: 3, clientX: 40, clientY: 20 });
    expect(container.querySelector("[data-st-move-preview]")).toBeNull();
    fireEvent.pointerUp(window, { pointerId: 3 });
  });

  it("movable 策略拒绝业务节点时，整节点与抓手均不可拖", async () => {
    const { container } = await renderDag({
      movable: (node) => node.id !== "a",
      moveSource: "node",
    });
    const wrapper = container.querySelector<HTMLElement>('[data-node-id="a"]');
    if (!wrapper) throw new Error("缺少节点 a");
    expect(wrapper.getAttribute("draggable")).toBeNull();
    expect(wrapper.getAttribute("data-draggable")).toBe("false");

    fireEvent.pointerDown(wrapper, { pointerId: 1, button: 0, clientX: 10, clientY: 20 });
    fireEvent.pointerMove(window, { pointerId: 1, clientX: 40, clientY: 20 });
    expect(container.querySelector("[data-st-move-preview]")).toBeNull();
    fireEvent.pointerUp(window, { pointerId: 1 });

    cleanup();
    const { container: handleContainer } = await renderDag({
      movable: (node) => node.id !== "a",
      moveSource: "handle",
    });
    const handle = handleContainer.querySelector<HTMLElement>(
      '[data-node-id="a"] .st__node-drag-handle',
    );
    if (!handle) throw new Error("缺少拖拽抓手");
    expect(handle.hasAttribute("data-st-drag-handle")).toBe(true);
    expect(handle.getAttribute("data-disabled")).toBe("true");

    fireEvent.pointerDown(handle, { pointerId: 2, button: 0, clientX: 10, clientY: 20 });
    fireEvent.pointerMove(window, { pointerId: 2, clientX: 40, clientY: 20 });
    expect(handleContainer.querySelector("[data-st-move-preview]")).toBeNull();
    fireEvent.pointerUp(window, { pointerId: 2 });
  });
});
