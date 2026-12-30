import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";
import type { LayoutSnapshot } from "../../types/canvas.ts";
import type { Viewport } from "../../types/general.ts";
import MiniMap from "../MiniMap.tsx";
import { makeContextValue, withContext } from "./context-fixture.tsx";

const snapshot: LayoutSnapshot = {
  edgeRoutes: new Map(),
  graph: {
    nodes: [{ id: "a" }, { id: "b" }],
    edges: [],
  },
  positions: new Map([
    ["a", { x: 0, y: 0 }],
    ["b", { x: 200, y: 100 }],
  ]),
  dimensions: new Map([
    ["a", { width: 100, height: 40 }],
    ["b", { width: 100, height: 40 }],
  ]),
};

describe("MiniMap", () => {
  it("绘制认证布局的节点矩形与完整落在内容区内的视口矩形", () => {
    const { container } = render(
      withContext(
        makeContextValue({
          getLayoutSnapshot: () => snapshot,
          canvasSize: { width: 100, height: 60 },
        }),
        <MiniMap />,
      ),
    );

    const nodes = container.querySelectorAll<HTMLElement>(".st__minimap-node");
    expect(nodes).toHaveLength(2);
    expect(nodes[0].dataset.minimapNodeId).toBe("a");
    expect(Number.parseFloat(nodes[0].style.width)).toBeGreaterThan(0);
    expect(Number.parseFloat(nodes[0].style.height)).toBeGreaterThan(0);

    const viewport = screen.getByTestId("st-minimap-viewport");
    expect(Number.parseFloat(viewport.style.width)).toBeGreaterThan(0);
    expect(Number.parseFloat(viewport.style.height)).toBeGreaterThan(0);
  });

  it("内容等比居中并保留 padding 留白", () => {
    const { container } = render(
      withContext(makeContextValue({ getLayoutSnapshot: () => snapshot }), <MiniMap />),
    );

    const scene = container.querySelector<HTMLElement>(".st__minimap-scene");
    expect(scene?.style.left).toBe("8px");
    expect(scene?.style.top).toBe("8px");
    expect(scene?.style.width).toBe("164px");
    expect(scene?.style.height).toBe("104px");

    const nodes = container.querySelectorAll<HTMLElement>(".st__minimap-node");
    const firstLeft = Number.parseFloat(nodes[0].style.left);
    const firstTop = Number.parseFloat(nodes[0].style.top);
    const secondRight =
      Number.parseFloat(nodes[1].style.left) + Number.parseFloat(nodes[1].style.width);
    const secondBottom =
      Number.parseFloat(nodes[1].style.top) + Number.parseFloat(nodes[1].style.height);
    expect(Number.parseFloat(nodes[0].style.width)).toBeCloseTo((164 * 100) / 300);
    expect(Number.parseFloat(nodes[0].style.height)).toBeCloseTo((164 * 40) / 300);
    expect(firstLeft).toBeCloseTo(0);
    expect(secondRight).toBeCloseTo(164);
    expect((firstTop + secondBottom) / 2).toBeCloseTo(104 / 2);
    expect(firstTop).toBeGreaterThan(0);
  });

  it("maxScale 限制内容放大倍率，非法值忽略", () => {
    const { container, rerender } = render(
      withContext(
        makeContextValue({ getLayoutSnapshot: () => snapshot }),
        <MiniMap maxScale={0.2} />,
      ),
    );
    const capped = container.querySelectorAll<HTMLElement>(".st__minimap-node");
    expect(Number.parseFloat(capped[0].style.width)).toBeCloseTo(20);
    expect(Number.parseFloat(capped[0].style.height)).toBeCloseTo(8);
    const left = Number.parseFloat(capped[0].style.left);
    const right =
      Number.parseFloat(capped[1].style.left) + Number.parseFloat(capped[1].style.width);
    expect((left + right) / 2).toBeCloseTo(164 / 2);
    expect(left).toBeGreaterThan(0);

    rerender(
      withContext(
        makeContextValue({ getLayoutSnapshot: () => snapshot }),
        <MiniMap maxScale={0} />,
      ),
    );
    const ignored = container.querySelector<HTMLElement>(".st__minimap-node");
    expect(Number.parseFloat(ignored!.style.width)).toBeCloseTo((164 * 100) / 300);
  });

  it("视口框超出内容区时仍按比例渲染，交由整个小地图裁剪", () => {
    const { container, unmount } = render(
      withContext(
        makeContextValue({
          getLayoutSnapshot: () => snapshot,
          canvasSize: { width: 800, height: 400 },
        }),
        <MiniMap />,
      ),
    );
    const oversized = screen.getByTestId("st-minimap-viewport");
    expect(Number.parseFloat(oversized.style.width)).toBeGreaterThan(164);
    expect(Number.parseFloat(oversized.style.height)).toBeGreaterThan(104);
    expect(container.querySelectorAll(".st__minimap-node")).toHaveLength(2);
    unmount();

    render(
      withContext(
        makeContextValue({
          getLayoutSnapshot: () => snapshot,
          canvasSize: { width: 100, height: 60 },
          viewport: { x: 10, y: 0, zoom: 1 },
        }),
        <MiniMap />,
      ),
    );
    const panned = screen.getByTestId("st-minimap-viewport");
    expect(Number.parseFloat(panned.style.left)).toBeLessThan(0);
  });

  it("视口框颜色默认生成在小地图根节点 CSS 变量上", () => {
    const { container } = render(
      withContext(makeContextValue({ getLayoutSnapshot: () => snapshot }), <MiniMap />),
    );
    const minimap = container.querySelector<HTMLElement>(".st__minimap");

    expect(minimap?.style.getPropertyValue("--st-minimap-viewport-stroke")).toBe("#2563eb");
    expect(minimap?.style.getPropertyValue("--st-minimap-viewport-fill")).toBe(
      "rgb(37 99 235 / 12%)",
    );
  });

  it("视口框颜色 props 覆盖小地图根节点 CSS 变量", () => {
    const { container, rerender } = render(
      withContext(
        makeContextValue({ getLayoutSnapshot: () => snapshot }),
        <MiniMap viewportBorderColor="#ff0000" viewportBackgroundColor="#00ff0080" />,
      ),
    );
    const minimap = container.querySelector<HTMLElement>(".st__minimap");

    expect(minimap?.style.getPropertyValue("--st-minimap-viewport-stroke")).toBe("#ff0000");
    expect(minimap?.style.getPropertyValue("--st-minimap-viewport-fill")).toBe("#00ff0080");

    rerender(withContext(makeContextValue({ getLayoutSnapshot: () => snapshot }), <MiniMap />));
    const resetMinimap = container.querySelector<HTMLElement>(".st__minimap");
    expect(resetMinimap?.style.getPropertyValue("--st-minimap-viewport-stroke")).toBe("#2563eb");
    expect(resetMinimap?.style.getPropertyValue("--st-minimap-viewport-fill")).toBe(
      "rgb(37 99 235 / 12%)",
    );
  });

  it("offsetX/offsetY 设置相对停靠边的距离", () => {
    const { container, rerender } = render(withContext(makeContextValue(), <MiniMap />));
    const minimap = container.querySelector<HTMLElement>(".st__minimap");
    expect(minimap?.style.right).toBe("16px");
    expect(minimap?.style.bottom).toBe("16px");

    rerender(withContext(makeContextValue(), <MiniMap offsetX={240} offsetY={48} />));
    expect(minimap?.style.right).toBe("240px");
    expect(minimap?.style.bottom).toBe("48px");

    rerender(
      withContext(makeContextValue(), <MiniMap position="top-left" offsetX={240} offsetY={48} />),
    );
    expect(minimap?.style.left).toBe("240px");
    expect(minimap?.style.top).toBe("48px");
  });

  it("空布局不渲染场景与空状态提示", () => {
    const { container } = render(withContext(makeContextValue(), <MiniMap />));

    expect(container.querySelector(".st__minimap-scene")).toBeNull();
    expect(container.querySelector(".st__minimap-node")).toBeNull();
    expect(screen.queryByTestId("st-minimap-empty")).toBeNull();
    expect(screen.queryByTestId("st-minimap-viewport")).toBeNull();
  });

  it("点击缩略图把视口中心移到点击处", () => {
    const setViewport = vi.fn();
    const { container } = render(
      withContext(
        makeContextValue({ getLayoutSnapshot: () => snapshot, setViewport }),
        <MiniMap />,
      ),
    );

    const scene = container.querySelector<HTMLElement>(".st__minimap-scene");
    if (!scene) throw new Error("缺少缩略图内容区");
    vi.spyOn(scene, "getBoundingClientRect").mockReturnValue({
      x: 0,
      y: 0,
      width: 164,
      height: 104,
      top: 0,
      left: 0,
      right: 164,
      bottom: 104,
      toJSON: () => ({}),
    });

    fireEvent.click(scene, { clientX: 82, clientY: 52 });

    expect(setViewport).toHaveBeenCalledTimes(1);
    const next = setViewport.mock.calls[0][0] as Viewport;
    expect(next.zoom).toBe(1);
    expect(Number.isFinite(next.x)).toBe(true);
    expect(Number.isFinite(next.y)).toBe(true);
  });
});
