import { act, render, screen, waitFor } from "@testing-library/react";
import { createRef } from "react";
import { describe, expect, it } from "vite-plus/test";
import MiniMap from "../additional-components/MiniMap.tsx";
import StDag from "../container/StDag.tsx";
import type { StDagHandle } from "../types/canvas.ts";
import type { LayoutInput, LayoutResult } from "../types/layout.ts";
import type { Edge, Node, PlanarityChecker } from "../types/st.ts";
import "../styles/style.css";

const alwaysPlanar: PlanarityChecker = { test: () => ({ planar: true }) };
const nodes: Node[] = [
  { id: "s", width: 100, height: 40 },
  { id: "t", width: 100, height: 40 },
];
const edges: Edge[] = [{ source: "s", target: "t" }];

function fixedEngine(input: LayoutInput): LayoutResult {
  return {
    positions: new Map(
      input.nodes.map((node) => [node.id, { x: node.id === "s" ? 0 : 3900, y: 180 }]),
    ),
    routes: new Map(),
    status: { certified: true },
  };
}

describe("MiniMap 视口框与样式（真实浏览器）", () => {
  it("内容居中留白，视口框由整个小地图裁剪，颜色由根节点 CSS 变量驱动", async () => {
    const ref = createRef<StDagHandle>();
    const { container } = render(
      <StDag
        ref={ref}
        nodes={nodes}
        edges={edges}
        layoutEngine={fixedEngine}
        planarity={alwaysPlanar}
        width={800}
        height={400}
        minZoom={0.1}
        maxZoom={2}
      >
        <MiniMap
          viewportBorderColor="rgb(255, 0, 0)"
          viewportBackgroundColor="rgba(0, 128, 0, 0.2)"
        />
      </StDag>,
    );
    await waitFor(() => expect(container.querySelector('[data-node-id="t"]')).toBeTruthy());

    const scene = container.querySelector<HTMLElement>(".st__minimap-scene")!;
    const viewport = screen.getByTestId("st-minimap-viewport");
    expect(getComputedStyle(viewport).borderTopColor).toBe("rgb(255, 0, 0)");
    expect(getComputedStyle(viewport).backgroundColor).toBe("rgba(0, 128, 0, 0.2)");

    const sceneRect = scene.getBoundingClientRect();
    const nodeRects = Array.from(container.querySelectorAll<HTMLElement>(".st__minimap-node")).map(
      (node) => node.getBoundingClientRect(),
    );
    const contentTop = Math.min(...nodeRects.map((rect) => rect.top));
    const contentBottom = Math.max(...nodeRects.map((rect) => rect.bottom));
    expect((contentTop + contentBottom) / 2).toBeCloseTo(sceneRect.top + sceneRect.height / 2, 0);
    expect(Math.min(...nodeRects.map((rect) => rect.left))).toBeGreaterThanOrEqual(sceneRect.left);
    expect(Math.max(...nodeRects.map((rect) => rect.right))).toBeLessThanOrEqual(sceneRect.right);

    await act(async () => {
      for (let index = 0; index < 12; index += 1) ref.current?.zoomOut();
    });
    const minimap = container.querySelector<HTMLElement>(".st__minimap")!;
    await waitFor(() =>
      expect(
        screen.getByTestId("st-minimap-viewport").getBoundingClientRect().width,
      ).toBeGreaterThan(minimap.getBoundingClientRect().width),
    );
    expect(getComputedStyle(scene).overflow).toBe("visible");
    expect(getComputedStyle(minimap).overflow).toBe("hidden");
    expect(container.querySelectorAll(".st__minimap-node")).toHaveLength(2);
  });
});
