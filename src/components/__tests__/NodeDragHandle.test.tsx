// @vitest-environment jsdom
import type { ReactNode } from "react";
import { cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vite-plus/test";
import NodeDragHandle from "../Nodes/NodeDragHandle.tsx";
import useNodeDragHandle from "../../hooks/useNodeDragHandle.ts";
import { ST_DAG_NODE_DRAG_MIME, getNodeDragId, isNodeDrag } from "../../utils/node-drag.ts";
import { FakeDataTransfer, dragEvent } from "../../utils/__tests__/drag-fixture.ts";

afterEach(cleanup);

function renderInNode(nodeId: string, children: ReactNode) {
  return render(<div data-st-dag-node={nodeId}>{children}</div>);
}

describe("NodeDragHandle", () => {
  it("拖拽时写入自定义 MIME，并把整个节点盒设为拖拽预览", () => {
    const { container } = renderInNode("a", <NodeDragHandle nodeId="a" />);
    const node = container.querySelector<HTMLElement>("[data-st-dag-node]");
    if (!node) throw new Error("缺少节点盒");
    node.getBoundingClientRect = () =>
      ({
        left: 100,
        top: 50,
        width: 200,
        height: 80,
        right: 300,
        bottom: 130,
        x: 100,
        y: 50,
        toJSON: () => ({}),
      }) as DOMRect;

    const handle = container.querySelector<HTMLElement>(".st-dag__node-drag-handle");
    if (!handle) throw new Error("缺少拖拽抓手");
    expect(handle.getAttribute("draggable")).toBe("true");
    expect(handle.getAttribute("data-disabled")).toBe("false");
    expect(handle.getAttribute("title")).toBe("拖动节点");
    expect(handle.querySelectorAll("svg circle")).toHaveLength(6);

    const dataTransfer = new FakeDataTransfer();
    const event = dragEvent("dragstart", dataTransfer, { clientX: 130, clientY: 70 });
    fireEvent(handle, event);

    expect(event.defaultPrevented).toBe(false);
    expect(dataTransfer.effectAllowed).toBe("move");
    expect(dataTransfer.getData(ST_DAG_NODE_DRAG_MIME)).toBe("a");
    expect(isNodeDrag(dataTransfer as unknown as DataTransfer)).toBe(true);
    expect(getNodeDragId(dataTransfer as unknown as DataTransfer)).toBe("a");
    expect(dataTransfer.dragImageCalls).toEqual([{ image: node, x: 30, y: 20 }]);
  });

  it("disabled 时不可拖拽且不写入 payload", () => {
    const { container } = renderInNode("a", <NodeDragHandle nodeId="a" disabled />);
    const handle = container.querySelector<HTMLElement>(".st-dag__node-drag-handle");
    if (!handle) throw new Error("缺少拖拽抓手");

    expect(handle.getAttribute("draggable")).toBe("false");
    expect(handle.getAttribute("data-disabled")).toBe("true");

    const dataTransfer = new FakeDataTransfer();
    const event = dragEvent("dragstart", dataTransfer);
    fireEvent(handle, event);

    expect(event.defaultPrevented).toBe(true);
    expect(dataTransfer.types).toEqual([]);
    expect(dataTransfer.dragImageCalls).toEqual([]);
  });

  it("支持自定义内容和提示文案；节点盒外不设置 drag image", () => {
    const { container } = render(
      <NodeDragHandle nodeId="a" title="移动节点">
        <span data-testid="custom-handle">::</span>
      </NodeDragHandle>,
    );
    const handle = container.querySelector<HTMLElement>(".st-dag__node-drag-handle");
    if (!handle) throw new Error("缺少拖拽抓手");
    expect(handle.getAttribute("title")).toBe("移动节点");
    expect(container.querySelector("svg")).toBeNull();
    expect(container.querySelector('[data-testid="custom-handle"]')).toBeTruthy();

    const dataTransfer = new FakeDataTransfer();
    fireEvent(handle, dragEvent("dragstart", dataTransfer));
    expect(dataTransfer.getData(ST_DAG_NODE_DRAG_MIME)).toBe("a");
    expect(dataTransfer.dragImageCalls).toEqual([]);
  });

  it("useNodeDragHandle 可把拖拽行为展开到任意元素并选择 self 预览", () => {
    function CustomHandle({ nodeId }: { nodeId: string }) {
      const handle = useNodeDragHandle<HTMLDivElement>({ nodeId, dragImage: "self" });
      return (
        <div data-testid="custom-handle" {...handle}>
          <svg aria-hidden="true" />
        </div>
      );
    }

    const { container } = renderInNode("a", <CustomHandle nodeId="a" />);
    const node = container.querySelector<HTMLElement>("[data-st-dag-node]");
    const handle = container.querySelector<HTMLElement>('[data-testid="custom-handle"]');
    if (!node || !handle) throw new Error("缺少节点盒或自定义抓手");
    node.getBoundingClientRect = () =>
      ({
        left: 100,
        top: 50,
        width: 200,
        height: 80,
        right: 300,
        bottom: 130,
        x: 100,
        y: 50,
        toJSON: () => ({}),
      }) as DOMRect;

    expect(handle.getAttribute("draggable")).toBe("true");
    expect(handle.hasAttribute("data-st-dag-drag-handle")).toBe(true);

    const dataTransfer = new FakeDataTransfer();
    const event = dragEvent("dragstart", dataTransfer, { clientX: 130, clientY: 70 });
    fireEvent(handle, event);

    expect(event.defaultPrevented).toBe(false);
    expect(dataTransfer.getData(ST_DAG_NODE_DRAG_MIME)).toBe("a");
    expect(dataTransfer.dragImageCalls).toEqual([]);
  });
});
