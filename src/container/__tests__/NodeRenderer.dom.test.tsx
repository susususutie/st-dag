import { render } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import NodeRenderer from "../NodeRenderer.tsx";
import type { StDagNodeStructure } from "../../types/st.ts";

beforeEach(() => {
  (globalThis as any).ResizeObserver = class {
    observe() {}
    disconnect() {}
  };
});

const nodes = [
  { id: "s", type: "source" as const, data: { label: "S" }, width: 80, height: 40 },
  { id: "a", type: "default" as const, data: { label: "A" }, width: 80, height: 40 },
  { id: "j", type: "junction" as const, data: { label: "J" }, width: 80, height: 40 },
  { id: "t", type: "target" as const, data: { label: "T" }, width: 80, height: 40 },
];

const positions = new Map([
  ["s", { x: 0, y: 0 }],
  ["a", { x: 100, y: 0 }],
  ["j", { x: 200, y: 0 }],
  ["t", { x: 300, y: 0 }],
]);

const structures = new Map<string, StDagNodeStructure>([
  [
    "s",
    {
      parallel: false,
      branchCount: 0,
      branchIndex: null,
      branchSize: null,
      isSource: true,
      isTarget: false,
      interactive: true,
    },
  ],
  [
    "a",
    {
      parallel: true,
      branchCount: 2,
      branchIndex: 0,
      branchSize: 1,
      isSource: false,
      isTarget: false,
      interactive: true,
    },
  ],
  [
    "j",
    {
      parallel: true,
      branchCount: 2,
      branchIndex: 0,
      branchSize: 1,
      isSource: false,
      isTarget: false,
      interactive: true,
    },
  ],
  [
    "t",
    {
      parallel: false,
      branchCount: 0,
      branchIndex: null,
      branchSize: null,
      isSource: false,
      isTarget: true,
      interactive: true,
    },
  ],
]);

const ok = { ok: true as const, graph: { nodes: [], edges: [] } };

describe("NodeRenderer", () => {
  it("渲染内置类型并应用选中态/位置", () => {
    const { container } = render(
      <NodeRenderer
        nodes={nodes}
        positions={positions}
        selectedId="a"
        onSelect={vi.fn()}
        onMeasure={vi.fn()}
        deletable={false}
        movable={false}
        dragSource="node"
        structures={structures}
        onDeleteNode={vi.fn(async () => ok)}
      />,
    );
    expect(container.querySelectorAll("[data-st-node]").length).toBe(4);
    expect(container.querySelector('[data-node-id="a"]')?.getAttribute("data-selected")).toBe(
      "true",
    );
    expect(container.querySelector('[data-node-id="s"]')?.getAttribute("data-selected")).toBe(
      "false",
    );
    expect((container.querySelector('[data-node-id="t"]') as HTMLElement).style.transform).toBe(
      "translate(300px, 0px)",
    );
  });

  it("自定义 nodeTypes 覆盖同名类型，未知类型回退 DefaultNode", () => {
    const { container } = render(
      <NodeRenderer
        nodes={[
          { id: "x", type: "source", data: { label: "X" } },
          { id: "y", type: "mystery", data: { label: "Y" } },
        ]}
        positions={
          new Map([
            ["x", { x: 0, y: 0 }],
            ["y", { x: 1, y: 1 }],
          ])
        }
        nodeTypes={{ source: ({ data }) => <span>custom-{String(data.label)}</span> }}
        selectedId={null}
        onSelect={vi.fn()}
        onMeasure={vi.fn()}
        deletable={false}
        movable={false}
        dragSource="node"
        structures={new Map()}
        onDeleteNode={vi.fn(async () => ok)}
      />,
    );
    expect(container.textContent).toContain("custom-X");
    expect(container.textContent).toContain("Y");
  });

  it("deletable/movable：布尔开启时仅普通节点可用；source/target/junction/interactive=false 不可用", () => {
    const { container } = render(
      <NodeRenderer
        nodes={[...nodes, { id: "x", type: "default", data: { label: "X" }, interactive: false }]}
        positions={new Map([...positions, ["x", { x: 400, y: 0 }]])}
        selectedId={null}
        onSelect={vi.fn()}
        onMeasure={vi.fn()}
        deletable={true}
        movable={true}
        dragSource="node"
        structures={
          new Map([
            ...structures,
            [
              "x",
              {
                parallel: false,
                branchCount: 0,
                branchIndex: null,
                branchSize: null,
                isSource: false,
                isTarget: false,
                interactive: true,
              },
            ],
          ])
        }
        onDeleteNode={vi.fn(async () => ok)}
      />,
    );
    // dragSource=node（全局默认）时，普通可移动节点整节点可拖
    expect(container.querySelector('[data-node-id="a"]')?.getAttribute("data-draggable")).toBe(
      "true",
    );
    for (const id of ["s", "j", "t", "x"]) {
      expect(
        container.querySelector(`[data-node-id="${id}"]`)?.getAttribute("data-draggable"),
      ).toBe("false");
    }
  });

  it("deletable/movable 为函数时按节点/结构决策", () => {
    const deletable = vi.fn((node: any) => node.id === "a");
    const movable = vi.fn((node: any) => node.id === "a");
    render(
      <NodeRenderer
        nodes={nodes}
        positions={positions}
        selectedId={null}
        onSelect={vi.fn()}
        onMeasure={vi.fn()}
        deletable={deletable}
        movable={movable}
        dragSource="node"
        structures={structures}
        onDeleteNode={vi.fn(async () => ok)}
      />,
    );
    // deletable 对非 source/target 的可交互节点判定（a、j）；movable 还会排除 junction
    expect(deletable.mock.calls.map((c: any[]) => c[0].id)).toEqual(["a", "j"]);
    expect(movable.mock.calls.map((c: any[]) => c[0].id)).toEqual(["a"]);
  });
});
