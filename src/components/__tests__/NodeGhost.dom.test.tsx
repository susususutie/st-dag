import { render } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";
import NodeGhost from "../NodeGhost.tsx";
import type { NodeGhostOptions } from "../../types/canvas.ts";
import type { Graph } from "../../types/st.ts";
import {
  makeContextValue,
  withContext,
} from "../../additional-components/__tests__/context-fixture.tsx";
import type { StDagReactive } from "../../store/types.ts";

const graph: Graph = {
  nodes: [{ id: "a", data: {}, width: 100, height: 40 }],
  edges: [],
};

function renderGhost(nodeGhost?: false | NodeGhostOptions, initial: Partial<StDagReactive> = {}) {
  const base = makeContextValue({ getGraph: () => graph });
  const view = render(withContext(base, <NodeGhost />, initial, { nodeGhost }));
  const rerenderWith = (reactive: Partial<StDagReactive>) => {
    view.rerender(withContext(base, <NodeGhost />, reactive, { nodeGhost }));
  };
  return { ...view, rerenderWith };
}

describe("NodeGhost", () => {
  it("未拖拽时不渲染；调试覆盖 isMoving 可强制显示默认单元素幽灵", () => {
    const idle = renderGhost();
    expect(idle.container.querySelector("[data-st-node-ghost]")).toBeNull();

    const { container } = renderGhost({
      size: 24,
      isMoving: true,
      nodeGhostX: 100,
      nodeGhostY: 50,
      nodeGhostId: "a",
    });
    const ghost = container.querySelector<HTMLElement>("[data-st-node-ghost]")!;
    expect(ghost.className).toBe("st__node-ghost");
    expect(ghost.hasAttribute("data-st-node-ghost")).toBe(true);
    expect(ghost.getAttribute("data-node-id")).toBe("a");
    expect(ghost.getAttribute("data-over-target")).toBe("false");
    expect(ghost.style.left).toBe("100px");
    expect(ghost.style.top).toBe("50px");
    expect(ghost.style.getPropertyValue("--st-node-ghost-size")).toBe("24px");
    expect(ghost.style.getPropertyValue("--st-node-ghost-width")).toBe("24px");
    expect(ghost.style.getPropertyValue("--st-node-ghost-height")).toBe("24px");
    expect(ghost.children).toHaveLength(0);
  });

  it("nodeGhost=false 时不渲染", () => {
    const { container } = renderGhost(false, { isMoving: true, nodeGhostId: "a" });
    expect(container.querySelector("[data-st-node-ghost]")).toBeNull();
  });

  it("Reactive 层更新位置、宽高、origin 与命中态", () => {
    const { container, rerenderWith } = renderGhost(undefined, {
      isMoving: true,
      nodeGhostId: "a",
      nodeGhostWidth: 28,
      nodeGhostHeight: 28,
      nodeGhostOriginWidth: 100,
      nodeGhostOriginHeight: 40,
      nodeGhostX: 10,
      nodeGhostY: 20,
      nodeGhostActiveKey: "main:a->b",
    });
    const ghost = container.querySelector<HTMLElement>("[data-st-node-ghost]")!;
    expect(ghost.style.getPropertyValue("--st-node-ghost-size")).toBe("28px");
    expect(ghost.style.getPropertyValue("--st-node-ghost-origin-width")).toBe("100px");
    expect(ghost.style.getPropertyValue("--st-node-ghost-origin-height")).toBe("40px");
    expect(ghost.getAttribute("data-over-target")).toBe("true");

    rerenderWith({
      isMoving: true,
      nodeGhostId: "a",
      nodeGhostX: 120,
      nodeGhostY: 80,
      nodeGhostActiveKey: null,
    });
    expect(ghost.style.left).toBe("120px");
    expect(ghost.style.top).toBe("80px");
    expect(ghost.getAttribute("data-over-target")).toBe("false");

    rerenderWith({ isMoving: false });
    expect(container.querySelector("[data-st-node-ghost]")).toBeNull();
  });

  it("自定义 render 直接输出自有 DOM，不包 wrapper，并接收定位参数", () => {
    const renderFn = vi.fn(({ node, size, width, height, left, top, overTarget }) => (
      <div
        data-testid="custom-ghost"
        data-node={node?.id ?? "none"}
        data-size={`${size}:${width}x${height}`}
        data-left={left}
        data-top={top}
        data-over-target={String(overTarget)}
      />
    ));
    const { container, rerenderWith } = renderGhost(
      { size: 30, render: renderFn },
      { isMoving: true, nodeGhostId: "a" },
    );
    const custom = container.querySelector<HTMLElement>('[data-testid="custom-ghost"]')!;
    expect(container.querySelector("[data-st-node-ghost]")).toBeNull();
    expect(custom.parentElement).toBe(container);
    expect(custom.getAttribute("data-node")).toBe("a");
    expect(custom.getAttribute("data-size")).toBe("30:30x30");
    expect(custom.getAttribute("data-over-target")).toBe("false");

    rerenderWith({
      isMoving: true,
      nodeGhostId: "a",
      nodeGhostX: 42,
      nodeGhostY: 64,
      nodeGhostActiveKey: "main:a->b",
    });
    expect(renderFn).toHaveBeenLastCalledWith(
      expect.objectContaining({
        size: 30,
        width: 30,
        height: 30,
        left: 42,
        top: 64,
        overTarget: true,
      }),
    );
  });

  it("抓手级 nodeGhostRender 覆盖全局 render，静态 ReactNode 原样输出", () => {
    const globalRender = vi.fn(() => <span data-testid="global" />);
    const sessionRender = vi.fn(() => <span data-testid="session" />);
    const { container } = renderGhost(
      { render: globalRender },
      { isMoving: true, nodeGhostId: "a", nodeGhostRender: sessionRender },
    );
    expect(container.querySelector('[data-testid="session"]')).toBeTruthy();
    expect(container.querySelector('[data-testid="global"]')).toBeNull();
    expect(globalRender).not.toHaveBeenCalled();
  });
});
