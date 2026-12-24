import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";
import { StDagContext } from "../../contexts/StDagContext.tsx";
import type { StDagContextValue } from "../../contexts/StDagContext.tsx";
import NodeToolbar from "../NodeToolbar.tsx";

function ctx(overrides: Partial<StDagContextValue> = {}): StDagContextValue {
  return {
    uid: "u1",
    viewport: { x: 0, y: 0, zoom: 1 },
    canvasSize: { width: 800, height: 400 },
    minZoom: 0.5,
    maxZoom: 2,
    selectedNodeId: null,
    direction: "LR",
    setViewport: () => {},
    fitView: () => {},
    zoomIn: () => {},
    zoomOut: () => {},
    getViewport: () => ({ x: 0, y: 0, zoom: 1 }),
    getGraph: () => ({ nodes: [], edges: [] }),
    getLayoutSnapshot: () => ({
      graph: { nodes: [], edges: [] },
      positions: new Map([["n1", { x: 100, y: 50 }]]),
      dimensions: new Map([["n1", { width: 80, height: 40 }]]),
      edgeRoutes: new Map(),
    }),
    startNodeMove: () => {},
    ...overrides,
  };
}

function renderToolbar(
  ui: import("react").ReactElement,
  overrides: Partial<StDagContextValue> = {},
) {
  return render(<StDagContext.Provider value={ctx(overrides)}>{ui}</StDagContext.Provider>);
}

describe("NodeToolbar", () => {
  it("无目标节点或显式不可见时不渲染", () => {
    const { container } = renderToolbar(<NodeToolbar>t</NodeToolbar>);
    expect(container.querySelector('[data-testid="st-node-toolbar"]')).toBeNull();
    const { container: c2 } = renderToolbar(
      <NodeToolbar nodeId="n1" isVisible={false}>
        t
      </NodeToolbar>,
    );
    expect(c2.querySelector('[data-testid="st-node-toolbar"]')).toBeNull();
  });

  it("目标节点无布局信息时不渲染", () => {
    const { container } = renderToolbar(<NodeToolbar nodeId="missing">t</NodeToolbar>, {
      selectedNodeId: "missing",
    });
    expect(container.querySelector('[data-testid="st-node-toolbar"]')).toBeNull();
  });

  it("使用选中节点作为默认目标，position/align 写入 data 属性", () => {
    renderToolbar(
      <NodeToolbar position="after" align="start">
        hi
      </NodeToolbar>,
      { selectedNodeId: "n1" },
    );
    const bar = screen.getByTestId("st-node-toolbar");
    expect(bar.getAttribute("data-node-id")).toBe("n1");
    expect(bar.getAttribute("data-position")).toBe("after");
    expect(bar.getAttribute("data-align")).toBe("start");
    expect(bar.textContent).toBe("hi");
  });

  it("nodeId 优先于 selectedNodeId", () => {
    renderToolbar(<NodeToolbar nodeId="n1">x</NodeToolbar>, { selectedNodeId: "other" });
    expect(screen.getByTestId("st-node-toolbar").getAttribute("data-node-id")).toBe("n1");
  });

  it("LR 下四个 position 落在节点四侧", () => {
    const base = { selectedNodeId: "n1", direction: "LR" as const };
    const { rerender } = renderToolbar(<NodeToolbar position="cross-start" />, base);
    const s = (_pos: string) => (screen.getByTestId("st-node-toolbar") as HTMLElement).style;
    expect(s("cross-start").top).toBe("40px"); // 50 - 10
    rerender(
      <StDagContext.Provider value={ctx(base)}>
        <NodeToolbar position="cross-end" />
      </StDagContext.Provider>,
    );
    expect(s("cross-end").top).toBe("100px"); // 50+40+10
    rerender(
      <StDagContext.Provider value={ctx(base)}>
        <NodeToolbar position="before" />
      </StDagContext.Provider>,
    );
    expect(s("before").left).toBe("90px"); // 100 - 10
    rerender(
      <StDagContext.Provider value={ctx(base)}>
        <NodeToolbar position="after" />
      </StDagContext.Provider>,
    );
    expect(s("after").left).toBe("190px"); // 100+80+10
  });

  it("RL 下 before/after 沿主轴翻转，align=start/end 生效", () => {
    const base = { selectedNodeId: "n1", direction: "RL" as const };
    const { rerender } = renderToolbar(<NodeToolbar position="before" align="start" />, base);
    const bar = () => screen.getByTestId("st-node-toolbar") as HTMLElement;
    // RL before = right side
    expect(bar().style.left).toBe("190px");
    expect(bar().style.top).toBe("50px"); // align start -> top edge
    expect(bar().style.transform).toBe("translate(0, 0)");
    rerender(
      <StDagContext.Provider value={ctx(base)}>
        <NodeToolbar position="before" align="end" />
      </StDagContext.Provider>,
    );
    expect(bar().style.left).toBe("190px");
    expect(bar().style.top).toBe("90px"); // align end -> bottom edge
    expect(bar().style.transform).toBe("translate(0, -100%)");
  });

  it("TB/BT 下 cross-start/cross-end 映射到左右侧", () => {
    const base = { selectedNodeId: "n1", direction: "TB" as const };
    const { rerender } = renderToolbar(<NodeToolbar position="cross-start" />, base);
    const bar = () => screen.getByTestId("st-node-toolbar") as HTMLElement;
    expect(bar().style.left).toBe("90px"); // left side
    rerender(
      <StDagContext.Provider value={ctx({ ...base, direction: "BT" })}>
        <NodeToolbar position="cross-end" />
      </StDagContext.Provider>,
    );
    expect(bar().style.left).toBe("190px"); // right side
  });

  it("offset 与 viewport zoom 生效", () => {
    renderToolbar(<NodeToolbar nodeId="n1" offset={20} />, {
      viewport: { x: 10, y: 5, zoom: 2 },
    });
    const bar = screen.getByTestId("st-node-toolbar") as HTMLElement;
    // x = 10 + 100*2 = 210, y = 5 + 50*2 = 105, w=160, h=80
    // cross-start default, LR: top = y - offset = 85, left = x + w/2 = 290
    expect(bar.style.top).toBe("85px");
    expect(bar.style.left).toBe("290px");
  });
});
