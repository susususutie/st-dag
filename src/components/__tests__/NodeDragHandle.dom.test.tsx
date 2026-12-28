import type { ReactNode } from "react";
import { fireEvent, render, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";
import NodeDragHandle from "../Nodes/NodeDragHandle.tsx";
import useNodeDragHandle from "../../hooks/useNodeDragHandle.ts";
import type { NodeGhostRender, NodeProps, StDagProps } from "../../types/canvas.ts";
import type { LayoutInput, LayoutResult } from "../../types/layout.ts";
import type { PlanarityChecker, Edge, Node } from "../../types/st.ts";
import StDag from "../../container/StDag.tsx";

const alwaysPlanar: PlanarityChecker = { test: () => ({ planar: true }) };

function makeEngine() {
  return vi.fn((input: LayoutInput): LayoutResult => {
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

const nodes: Node[] = [
  { id: "s", type: "card", data: {}, width: 100, height: 40 },
  { id: "a", type: "card", data: {}, width: 120, height: 48 },
  { id: "t", type: "card", data: {}, width: 100, height: 40 },
];

const edges: Edge[] = [
  { source: "s", target: "a" },
  { source: "a", target: "t" },
];

function makeDefaultCardNode(nodeGhost?: NodeGhostRender) {
  return function CardNode(props: NodeProps) {
    const { id, movable, moveSource } = props;
    return (
      <div>
        <span data-testid={`label-${id}`}>{id}</span>
        {movable && moveSource === "handle" && (
          <NodeDragHandle nodeId={id} disabled={!movable} title="移动节点" nodeGhost={nodeGhost} />
        )}
      </div>
    );
  };
}

function renderDag(
  options: {
    CardNode?: (props: NodeProps) => ReactNode;
    moveSource?: StDagProps["moveSource"];
    nodeGhost?: StDagProps["nodeGhost"];
  } = {},
) {
  const CardNode = options.CardNode ?? makeDefaultCardNode();
  return render(
    <StDag
      defaultNodes={nodes}
      defaultEdges={edges}
      nodeTypes={{ card: CardNode }}
      layoutEngine={makeEngine()}
      planarity={alwaysPlanar}
      width={800}
      height={400}
      movable
      moveSource={options.moveSource ?? "handle"}
      nodeGhost={options.nodeGhost}
    />,
  );
}

function startHandleDrag(
  handle: HTMLElement,
  start = { x: 100, y: 100 },
  move = { x: 120, y: 100 },
) {
  fireEvent.pointerDown(handle, {
    pointerId: 1,
    button: 0,
    clientX: start.x,
    clientY: start.y,
  });
  fireEvent.pointerMove(window, {
    pointerId: 1,
    clientX: move.x,
    clientY: move.y,
  });
}

describe("NodeDragHandle", () => {
  it("抓手启动指针拖拽并渲染随画布缩放的默认圆形预览，不依赖 DataTransfer", async () => {
    const { container } = renderDag();
    await waitFor(() => expect(container.querySelector('[data-node-id="a"]')).toBeTruthy());
    const wrapper = container.querySelector<HTMLElement>('[data-node-id="a"]');
    const handle = wrapper?.querySelector<HTMLElement>(".st__node-drag-handle");
    if (!wrapper || !handle) throw new Error("缺少节点或拖拽抓手");

    expect(wrapper.getAttribute("draggable")).toBeNull();
    expect(handle.getAttribute("draggable")).toBeNull();
    expect(handle.hasAttribute("data-st-drag-handle")).toBe(true);
    expect(handle.getAttribute("data-disabled")).toBe("false");
    expect(handle.getAttribute("title")).toBe("移动节点");
    expect(handle.querySelectorAll("svg circle")).toHaveLength(6);

    startHandleDrag(handle, { x: 100, y: 100 }, { x: 120, y: 104 });
    await waitFor(() => expect(container.querySelector("[data-st-node-ghost]")).toBeTruthy());
    const ghost = container.querySelector<HTMLElement>("[data-st-node-ghost]");
    if (!ghost) throw new Error("缺少节点幽灵");
    expect(ghost.getAttribute("data-node-id")).toBe("a");
    expect(ghost.getAttribute("data-over-target")).toBe("false");
    expect(ghost.classList.contains("st__node-ghost")).toBe(true);
    expect(ghost.style.left).toBe("120px");
    expect(ghost.style.top).toBe("104px");
    expect(ghost.style.getPropertyValue("--st-node-ghost-origin-width")).toBe("120px");
    expect(ghost.style.getPropertyValue("--st-node-ghost-origin-height")).toBe("48px");
    expect(ghost.style.getPropertyValue("--st-node-ghost-size")).toBe("24px");
    // 幽灵位于 .st__viewport 内，尺寸随画布 transform scale(zoom) 一起缩放
    expect(ghost.closest(".st__viewport")).toBeTruthy();

    fireEvent.pointerMove(window, { pointerId: 1, clientX: 160, clientY: 80 });
    await waitFor(() => expect(ghost.style.left).toBe("160px"));
    expect(ghost.style.top).toBe("80px");

    fireEvent.pointerUp(window, { pointerId: 1 });
    await waitFor(() => expect(container.querySelector("[data-st-node-ghost]")).toBeNull());
  });

  it("nodeGhost 支持自定义节点或按节点信息渲染的函数，并覆盖画布 nodeGhost", async () => {
    const customPreview = <span data-testid="custom-preview">P</span>;
    const seen = vi.fn(
      (info: {
        node: Node | null;
        width: number;
        height: number;
        size: number;
        overTarget: boolean;
      }) => (
        <span data-testid="fn-preview">
          {info.node?.id}:{info.width}x{info.height}:{info.size}:{String(info.overTarget)}
        </span>
      ),
    );
    const customCard = makeDefaultCardNode(customPreview);
    const view = renderDag({ CardNode: customCard, nodeGhost: { render: seen } });
    await waitFor(() => expect(view.container.querySelector(".st__node-drag-handle")).toBeTruthy());
    const handle = view.container.querySelector<HTMLElement>(".st__node-drag-handle");
    if (!handle) throw new Error("缺少拖拽抓手");
    startHandleDrag(handle);
    await waitFor(() =>
      expect(view.container.querySelector('[data-testid="custom-preview"]')).toBeTruthy(),
    );
    expect(view.container.querySelector("[data-st-node-ghost]")).toBeNull();
    expect(seen).not.toHaveBeenCalled();
    fireEvent.pointerUp(window, { pointerId: 1 });

    // 抓手未提供 nodeGhost 时回退到 StDag 的 nodeGhost.render
    const second = renderDag({ nodeGhost: { render: seen } });
    await waitFor(() =>
      expect(second.container.querySelector(".st__node-drag-handle")).toBeTruthy(),
    );
    const defaultHandle = second.container.querySelector<HTMLElement>(".st__node-drag-handle");
    if (!defaultHandle) throw new Error("缺少拖拽抓手");
    startHandleDrag(defaultHandle);
    await waitFor(() =>
      expect(second.container.querySelector('[data-testid="fn-preview"]')).toBeTruthy(),
    );
    expect(second.container.querySelector('[data-testid="fn-preview"]')?.textContent).toBe(
      "a:24x24:24:false",
    );
    expect(seen).toHaveBeenCalledTimes(1);
    fireEvent.pointerUp(window, { pointerId: 1 });
  });

  it("disabled 抓手不启动拖拽；useNodeDragHandle 可展开到任意元素", async () => {
    const customHandleDown = vi.fn();
    function CustomHandleNode() {
      const handle = useNodeDragHandle<HTMLSpanElement>({ nodeId: "a" });
      return (
        <span
          data-testid="custom-handle"
          {...handle}
          onPointerDown={(event) => {
            customHandleDown(event.pointerId);
            handle.onPointerDown(event);
          }}
        />
      );
    }
    const customView = renderDag({
      CardNode: ({ movable, moveSource }) =>
        movable && moveSource === "handle" ? <CustomHandleNode /> : <span />,
    });
    await waitFor(() =>
      expect(customView.container.querySelector('[data-testid="custom-handle"]')).toBeTruthy(),
    );
    const custom = customView.container.querySelector<HTMLElement>('[data-testid="custom-handle"]');
    if (!custom) throw new Error("缺少自定义抓手");
    expect(custom.hasAttribute("data-st-drag-handle")).toBe(true);
    startHandleDrag(custom);
    expect(customHandleDown).toHaveBeenCalledWith(1);
    await waitFor(() =>
      expect(customView.container.querySelector("[data-st-node-ghost]")).toBeTruthy(),
    );
    fireEvent.pointerUp(window, { pointerId: 1 });

    const disabledView = renderDag({
      CardNode: ({ movable, moveSource }) =>
        movable && moveSource === "handle" ? <NodeDragHandle nodeId="a" disabled /> : <span />,
    });
    await waitFor(() =>
      expect(disabledView.container.querySelector(".st__node-drag-handle")).toBeTruthy(),
    );
    const disabled = disabledView.container.querySelector<HTMLElement>(".st__node-drag-handle");
    if (!disabled) throw new Error("缺少禁用抓手");
    expect(disabled.getAttribute("data-disabled")).toBe("true");
    startHandleDrag(disabled);
    expect(disabledView.container.querySelector("[data-st-node-ghost]")).toBeNull();
  });
});
