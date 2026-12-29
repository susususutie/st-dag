import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";
import Controls from "../additional-components/Controls.tsx";
import StDag from "../container/StDag.tsx";
import type { LayoutInput, LayoutResult } from "../types/layout.ts";
import type { Edge, Node, PlanarityChecker } from "../types/st.ts";
import "../styles/style.css";
import { saveScreenshot } from "./_helper.ts";

const alwaysPlanar: PlanarityChecker = { test: () => ({ planar: true }) };
const nodes: Node[] = [
  { id: "s", width: 100, height: 40 },
  { id: "a", width: 100, height: 40 },
  { id: "t", width: 100, height: 40 },
];
const edges: Edge[] = [
  { source: "s", target: "a" },
  { source: "a", target: "t" },
];

function fixedEngine(input: LayoutInput): LayoutResult {
  return {
    positions: new Map(input.nodes.map((node, index) => [node.id, { x: index * 200, y: 0 }])),
    routes: new Map(),
    status: { certified: true },
  };
}

function canvasRect(): DOMRect {
  const canvas = screen.getByTestId("st-dag");
  return canvas.getBoundingClientRect();
}

function nodeRect(id: string): DOMRect {
  const node = document.querySelector<HTMLElement>(`[data-node-id="${id}"]`);
  if (!node) throw new Error(`缺少节点 ${id}`);
  return node.getBoundingClientRect();
}

describe("fitView 避让与 1:1 对齐（真实浏览器）", () => {
  it("fitView padding 避开左侧区域，fit 选项 maxZoom 收紧自动拟合", async () => {
    render(
      <StDag
        nodes={nodes}
        edges={edges}
        layoutEngine={fixedEngine}
        planarity={alwaysPlanar}
        width={900}
        height={500}
        fitView={{ padding: { source: 160 }, maxZoom: 1.2 }}
      />,
    );
    await waitFor(() => expect(nodeRect("s").width).toBeCloseTo(120, 1));
    const root = canvasRect();
    const start = nodeRect("s");
    expect(start.left - root.left).toBeCloseTo(214, 1);
    expect(start.top - root.top).toBeCloseTo(226, 1);
    expect(nodeRect("t").right - root.left).toBeLessThanOrEqual(900 - 32);
    await saveScreenshot();
  });

  it("minZoom 触发主轴溢出时优先对齐 source 侧，交叉轴居中", async () => {
    render(
      <StDag
        nodes={nodes}
        edges={edges}
        layoutEngine={fixedEngine}
        planarity={alwaysPlanar}
        width={900}
        height={500}
        fitView={{ padding: { source: 160 }, minZoom: 1.5 }}
      />,
    );
    await waitFor(() => expect(nodeRect("s").width).toBeCloseTo(150, 1));
    const root = canvasRect();
    const start = nodeRect("s");
    expect(start.left - root.left).toBeCloseTo(160, 1);
    expect(start.top - root.top).toBeCloseTo(220, 1);
    expect(nodeRect("t").right - root.left).toBeGreaterThan(900);
    await saveScreenshot();
  });

  it("Controls 1:1 按全局 fitView padding 居中内容", async () => {
    render(
      <StDag
        nodes={nodes}
        edges={edges}
        layoutEngine={fixedEngine}
        planarity={alwaysPlanar}
        width={900}
        height={500}
        fitView={{ padding: { source: 160 } }}
      >
        <Controls offsetX={160} />
      </StDag>,
    );
    await waitFor(() => expect(nodeRect("s").width).toBeCloseTo(141.6, 1));
    fireEvent.click(screen.getByRole("button", { name: "重置为 100%" }));
    await waitFor(() => expect(nodeRect("s").width).toBeCloseTo(100, 1));
    const root = canvasRect();
    const start = nodeRect("s");
    expect(start.left - root.left).toBeCloseTo(264, 1);
    expect(start.top - root.top).toBeCloseTo(230, 1);
    const controls = document.querySelector<HTMLElement>(".st__controls");
    expect(controls?.style.left).toBe("160px");
    await saveScreenshot();
  });
});
