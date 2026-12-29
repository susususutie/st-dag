import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";
import type { LayoutSnapshot } from "../../types/canvas.ts";
import ControlButton from "../ControlButton.tsx";
import Controls from "../Controls.tsx";
import { makeContextValue, withContext } from "./context-fixture.tsx";

const snapshot: LayoutSnapshot = {
  graph: { nodes: [{ id: "a" }, { id: "b" }], edges: [] },
  positions: new Map([
    ["a", { x: 0, y: 0 }],
    ["b", { x: 200, y: 0 }],
  ]),
  dimensions: new Map([
    ["a", { width: 100, height: 40 }],
    ["b", { width: 100, height: 40 }],
  ]),
  edgeRoutes: new Map(),
};

describe("Controls", () => {
  it("点击按钮调用 context 的 zoom 与 fitView", () => {
    const zoomIn = vi.fn();
    const zoomOut = vi.fn();
    const fitView = vi.fn();
    render(withContext(makeContextValue({ zoomIn, zoomOut, fitView }), <Controls />));

    fireEvent.click(screen.getByRole("button", { name: "放大" }));
    fireEvent.click(screen.getByRole("button", { name: "缩小" }));
    fireEvent.click(screen.getByRole("button", { name: "适配视口" }));

    expect(zoomIn).toHaveBeenCalledTimes(1);
    expect(zoomOut).toHaveBeenCalledTimes(1);
    expect(fitView).toHaveBeenCalledTimes(1);
  });

  it("重置按钮按全局 fitView padding 把内容居中对齐到 100%", () => {
    const setViewport = vi.fn();
    const { rerender } = render(
      withContext(
        makeContextValue({
          viewport: { x: 0, y: 0, zoom: 1.5 },
          setViewport,
          getLayoutSnapshot: () => snapshot,
        }),
        <Controls />,
      ),
    );
    const reset = screen.getByRole("button", { name: "重置为 100%" });
    expect((reset as HTMLButtonElement).disabled).toBe(false);

    fireEvent.click(reset);

    const next = setViewport.mock.calls[0]?.[0];
    expect(next).toEqual({ zoom: 1, x: 250, y: 180 });

    rerender(
      withContext(
        makeContextValue({
          viewport: { x: 0, y: 0, zoom: 1.5 },
          setViewport,
          getLayoutSnapshot: () => snapshot,
          fitViewOptions: { padding: { source: 100 } },
        }),
        <Controls />,
      ),
    );
    fireEvent.click(screen.getByRole("button", { name: "重置为 100%" }));
    expect(setViewport.mock.calls[1]?.[0]).toEqual({ zoom: 1, x: 284, y: 180 });
  });

  it("已在 100% 或夹取极限时禁用重置按钮", () => {
    const { rerender } = render(withContext(makeContextValue(), <Controls />));
    expect(
      (screen.getByRole("button", { name: "重置为 100%" }) as HTMLButtonElement).disabled,
    ).toBe(true);

    rerender(
      withContext(makeContextValue({ viewport: { x: 0, y: 0, zoom: 1.0000005 } }), <Controls />),
    );
    expect(
      (screen.getByRole("button", { name: "重置为 100%" }) as HTMLButtonElement).disabled,
    ).toBe(true);

    rerender(
      withContext(
        makeContextValue({ viewport: { x: 0, y: 0, zoom: 1.5 }, minZoom: 1.5, maxZoom: 2 }),
        <Controls />,
      ),
    );
    expect(
      (screen.getByRole("button", { name: "重置为 100%" }) as HTMLButtonElement).disabled,
    ).toBe(true);
  });

  it("默认停靠在左下角，可切换位置并用 offset 生成停靠边距离", () => {
    const { container, rerender } = render(withContext(makeContextValue(), <Controls />));
    const controls = container.querySelector<HTMLElement>(".st__controls");
    expect(controls?.dataset.position).toBe("bottom-left");
    expect(controls?.style.left).toBe("16px");
    expect(controls?.style.bottom).toBe("16px");

    rerender(withContext(makeContextValue(), <Controls position="top-right" />));
    expect(controls?.dataset.position).toBe("top-right");
    expect(controls?.style.right).toBe("16px");
    expect(controls?.style.top).toBe("16px");

    rerender(
      withContext(
        makeContextValue(),
        <Controls position="bottom-right" offsetX={240} offsetY={48} />,
      ),
    );
    expect(controls?.style.right).toBe("240px");
    expect(controls?.style.bottom).toBe("48px");

    rerender(
      withContext(makeContextValue(), <Controls position="top-left" offsetX={240} offsetY={48} />),
    );
    expect(controls?.style.left).toBe("240px");
    expect(controls?.style.top).toBe("48px");

    rerender(
      withContext(makeContextValue(), <Controls position="none" offsetX={240} offsetY={48} />),
    );
    expect(controls?.style.left).toBe("");
    expect(controls?.style.top).toBe("");

    rerender(withContext(makeContextValue(), <Controls offsetX={Number.NaN} offsetY={12} />));
    expect(controls?.style.left).toBe("16px");
    expect(controls?.style.bottom).toBe("12px");
  });

  it("支持隐藏适配按钮和切换横向布局", () => {
    const { container } = render(
      withContext(makeContextValue(), <Controls showFitView={false} orientation="horizontal" />),
    );
    const controls = container.querySelector<HTMLElement>(".st__controls");
    expect(controls?.dataset.orientation).toBe("horizontal");
    expect(screen.queryByRole("button", { name: "适配视口" })).toBeNull();
  });

  it("showZoom 控制缩放按钮显示", () => {
    render(withContext(makeContextValue(), <Controls showZoom={false} />));
    expect(screen.queryByRole("button", { name: "放大" })).toBeNull();
    expect(screen.queryByRole("button", { name: "缩小" })).toBeNull();
    expect(screen.queryByRole("button", { name: "重置为 100%" })).toBeNull();
    expect(screen.getByRole("button", { name: "适配视口" })).toBeTruthy();
  });

  it("支持通过 ControlButton 渲染自定义按钮", () => {
    const onClick = vi.fn();
    render(
      withContext(
        makeContextValue(),
        <Controls>
          <ControlButton aria-label="自定义" onClick={onClick}>
            *
          </ControlButton>
        </Controls>,
      ),
    );
    fireEvent.click(screen.getByRole("button", { name: "自定义" }));
    expect(onClick).toHaveBeenCalledTimes(1);
  });
});
