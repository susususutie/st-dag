// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import NodeDragHandle from "../../components/Nodes/NodeDragHandle.tsx";
import type { StDagNodeProps } from "../../types/canvas.ts";
import type { StDagLayoutInput, StDagLayoutResult } from "../../types/layout.ts";
import type { PlanarityChecker, StDagEdge, StDagNode } from "../../types/st-dag.ts";
import { getNodeDragId, isNodeDrag } from "../../utils/node-drag.ts";
import { FakeDataTransfer, dragEvent } from "../../utils/__tests__/drag-fixture.ts";
import StDag from "../StDag.tsx";

const alwaysPlanar: PlanarityChecker = { test: () => ({ planar: true }) };

afterEach(cleanup);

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
  return function CardNode({ id, data, movable, dragSource }: StDagNodeProps) {
    const label = typeof data.label === "string" ? data.label : id;
    return (
      <div>
        <span data-testid={`label-${id}`}>{label}</span>
        {dragSource === "handle" && <NodeDragHandle nodeId={id} disabled={!movable} />}
        <button type="button" data-testid={`inner-button-${id}`} onClick={onInnerClick}>
          操作
        </button>
        <span data-testid={`no-select-${id}`} data-st-dag-no-select>
          禁选
        </span>
        <span data-testid={`no-drag-${id}`} data-st-dag-no-drag>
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
    onDragStart?: () => void;
    onSelectionChange?: (id: string | null) => void;
    onInnerClick?: () => void;
  } = {},
) {
  const CardNode = makeCardNode(options.onInnerClick ?? vi.fn());
  const view = render(
    <div onDragStart={options.onDragStart}>
      <StDag
        nodes={options.nodes ?? nodes}
        edges={edges}
        nodeTypes={{ card: CardNode }}
        movable={options.movable}
        layoutEngine={makeEngine()}
        planarity={alwaysPlanar}
        width={800}
        height={400}
        onSelectionChange={options.onSelectionChange}
      />
    </div>,
  );
  await waitFor(() => expect(view.container.querySelector('[data-edge-id="a->t"]')).toBeTruthy());
  return view;
}

describe("节点点击、拖拽与内部交互协调", () => {
  it("NodeWrapper 不承担 button 语义；点击节点表面选中，内部控件不选中也不清空选中", async () => {
    const onSelectionChange = vi.fn();
    const onInnerClick = vi.fn();
    const { container } = await renderDag({ onSelectionChange, onInnerClick });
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

    const handle = wrapper.querySelector<HTMLElement>(".st-dag__node-drag-handle");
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

  it("dragSource=node 由 wrapper 承载拖拽源，内部控件与禁拖区不触发整节点拖拽", async () => {
    const onDragStart = vi.fn();
    const wholeNodeNodes = nodes.map((node) =>
      node.id === "a" ? { ...node, dragSource: "node" as const } : node,
    );
    const { container } = await renderDag({
      nodes: wholeNodeNodes,
      movable: true,
      onDragStart,
    });
    const wrapper = container.querySelector<HTMLElement>('[data-node-id="a"]');
    if (!wrapper) throw new Error("缺少节点 a");

    expect(wrapper.getAttribute("role")).toBeNull();
    expect(wrapper.getAttribute("draggable")).toBe("true");
    expect(wrapper.getAttribute("data-draggable")).toBe("true");
    expect(wrapper.querySelector(".st-dag__node-drag-handle")).toBeNull();

    fireEvent.pointerDown(wrapper);
    const dataTransfer = new FakeDataTransfer();
    const startEvent = dragEvent("dragstart", dataTransfer, { clientX: 10, clientY: 20 });
    fireEvent(wrapper, startEvent);
    expect(startEvent.defaultPrevented).toBe(false);
    expect(isNodeDrag(dataTransfer as unknown as DataTransfer)).toBe(true);
    expect(getNodeDragId(dataTransfer as unknown as DataTransfer)).toBe("a");
    expect(dataTransfer.effectAllowed).toBe("move");
    expect(dataTransfer.dragImageCalls).toEqual([]);
    expect(onDragStart).toHaveBeenCalledTimes(1);

    // 拖拽结束后的 click 不误选中节点
    fireEvent.click(wrapper);
    expect(wrapper.getAttribute("data-selected")).toBe("false");

    const button = screen.getByTestId("inner-button-a");
    fireEvent.pointerDown(button);
    const blockedTransfer = new FakeDataTransfer();
    const blockedEvent = dragEvent("dragstart", blockedTransfer);
    fireEvent(wrapper, blockedEvent);
    expect(blockedEvent.defaultPrevented).toBe(true);
    expect(blockedTransfer.types).toEqual([]);
    expect(onDragStart).toHaveBeenCalledTimes(1);

    const noDrag = screen.getByTestId("no-drag-a");
    fireEvent.pointerDown(noDrag);
    const noDragTransfer = new FakeDataTransfer();
    const noDragEvent = dragEvent("dragstart", noDragTransfer);
    fireEvent(wrapper, noDragEvent);
    expect(noDragEvent.defaultPrevented).toBe(true);
    expect(noDragTransfer.types).toEqual([]);

    const nestedDrag = screen.getByTestId("nested-drag-a");
    fireEvent.pointerDown(nestedDrag);
    const nestedTransfer = new FakeDataTransfer();
    const nestedEvent = dragEvent("dragstart", nestedTransfer);
    fireEvent(wrapper, nestedEvent);
    expect(nestedEvent.defaultPrevented).toBe(true);
    expect(nestedTransfer.types).toEqual([]);

    fireEvent.pointerDown(wrapper);
    fireEvent.click(wrapper);
    await waitFor(() => expect(wrapper.getAttribute("data-selected")).toBe("true"));
  });

  it("dragSource=handle 仅抓手可拖，策略禁止移动时抓手禁用", async () => {
    const onDragStart = vi.fn();
    const { container } = await renderDag({ movable: true, onDragStart });
    const wrapper = container.querySelector<HTMLElement>('[data-node-id="a"]');
    const sourceWrapper = container.querySelector<HTMLElement>('[data-node-id="s"]');
    if (!wrapper || !sourceWrapper) throw new Error("缺少节点");
    const handle = wrapper.querySelector<HTMLElement>(".st-dag__node-drag-handle");
    const sourceHandle = sourceWrapper.querySelector<HTMLElement>(".st-dag__node-drag-handle");
    if (!handle || !sourceHandle) throw new Error("缺少拖拽抓手");

    expect(wrapper.getAttribute("draggable")).toBe("false");
    expect(wrapper.getAttribute("data-draggable")).toBe("false");
    expect(handle.getAttribute("draggable")).toBe("true");
    expect(handle.getAttribute("data-disabled")).toBe("false");
    expect(sourceWrapper.getAttribute("draggable")).toBe("false");
    expect(sourceHandle.getAttribute("draggable")).toBe("false");
    expect(sourceHandle.getAttribute("data-disabled")).toBe("true");

    wrapper.getBoundingClientRect = () =>
      ({
        left: 100,
        top: 50,
        width: 120,
        height: 48,
        right: 220,
        bottom: 98,
        x: 100,
        y: 50,
        toJSON: () => ({}),
      }) as DOMRect;
    const dataTransfer = new FakeDataTransfer();
    const event = dragEvent("dragstart", dataTransfer, { clientX: 110, clientY: 60 });
    fireEvent(handle, event);
    expect(event.defaultPrevented).toBe(false);
    expect(getNodeDragId(dataTransfer as unknown as DataTransfer)).toBe("a");
    expect(dataTransfer.effectAllowed).toBe("move");
    expect(dataTransfer.dragImageCalls).toEqual([{ image: wrapper, x: 10, y: 10 }]);
    expect(onDragStart).toHaveBeenCalledTimes(1);
  });

  it("movable 策略拒绝业务节点时，整节点与抓手均不可拖", async () => {
    const { container } = await renderDag({
      movable: (node) => node.id !== "a",
      nodes: nodes.map((node) => ({ ...node, dragSource: "node" as const })),
    });
    const wrapper = container.querySelector<HTMLElement>('[data-node-id="a"]');
    if (!wrapper) throw new Error("缺少节点 a");
    expect(wrapper.getAttribute("draggable")).toBe("false");
    expect(wrapper.getAttribute("data-draggable")).toBe("false");

    cleanup();
    const { container: handleContainer } = await renderDag({
      movable: (node) => node.id !== "a",
    });
    const handle = handleContainer.querySelector<HTMLElement>(
      '[data-node-id="a"] .st-dag__node-drag-handle',
    );
    if (!handle) throw new Error("缺少拖拽抓手");
    expect(handle.getAttribute("draggable")).toBe("false");
    expect(handle.getAttribute("data-disabled")).toBe("true");
  });
});
