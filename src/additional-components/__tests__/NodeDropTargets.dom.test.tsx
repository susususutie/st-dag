import { fireEvent, render, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";
import NodeDropTargets from "../NodeDropTargets.tsx";
import NodeDragHandle from "../../components/Nodes/NodeDragHandle.tsx";
import type { StDagEditResult, StDagNodeProps } from "../../types/canvas.ts";
import type { StDagLayoutInput, StDagLayoutResult } from "../../types/layout.ts";
import type { PlanarityChecker, StDagEdge, StDagNode } from "../../types/st.ts";
import { FakeDataTransfer, dragEvent } from "../../utils/__tests__/drag-fixture.ts";
import StDag from "../../container/StDag.tsx";

const alwaysPlanar: PlanarityChecker = { test: () => ({ planar: true }) };

const POSITIONS: Record<string, { x: number; y: number }> = {
  s: { x: 0, y: 0 },
  a: { x: 200, y: 0 },
  b: { x: 400, y: 0 },
  t: { x: 600, y: 0 },
};

function makeEngine() {
  return vi.fn((input: StDagLayoutInput): StDagLayoutResult => {
    const positions = new Map(
      input.nodes.map((node) => [node.id, POSITIONS[node.id] ?? { x: 0, y: 0 }]),
    );
    const routes = new Map(
      input.edges.map((edge, index) => {
        const source = POSITIONS[edge.source] ?? { x: 0, y: 0 };
        const target = POSITIONS[edge.target] ?? { x: 0, y: 0 };
        const y = 20 + index * 80;
        return [
          edge.id ?? `${edge.source}->${edge.target}`,
          [
            { x: source.x + 100, y },
            { x: target.x, y },
          ],
        ];
      }),
    );
    return { positions, routes, status: { certified: true } };
  });
}

function CardNode({ id, movable, dragSource }: StDagNodeProps) {
  return (
    <div>
      <span>{id}</span>
      {movable && dragSource === "handle" && <NodeDragHandle nodeId={id} />}
    </div>
  );
}

function makeNodes(ids: string[]): StDagNode[] {
  return ids.map((id) => ({ id, type: "card", data: {}, width: 100, height: 40 }));
}

function makeEdges(pairs: Array<[string, string]>): StDagEdge[] {
  return pairs.map(([source, target]) => ({ source, target }));
}

describe("NodeDropTargets", () => {
  it("画布内拖拽节点时自动显示移动目标，drop 后调用移动事务并回调结果", async () => {
    const nodes = makeNodes(["s", "a", "b", "t"]);
    const edges = makeEdges([
      ["s", "a"],
      ["a", "b"],
      ["b", "t"],
    ]);
    const onEdit =
      vi.fn<(event: { type: string; nodeId: string; result: StDagEditResult }) => void>();
    const { container } = render(
      <StDag
        defaultNodes={nodes}
        defaultEdges={edges}
        nodeTypes={{ card: CardNode }}
        movable
        dragSource="handle"
        layoutEngine={makeEngine()}
        planarity={alwaysPlanar}
        width={800}
        height={400}
      >
        <NodeDropTargets onEdit={onEdit} />
      </StDag>,
    );

    await waitFor(() => expect(container.querySelector('[data-edge-id="b->t"]')).toBeTruthy());
    const handle = container.querySelector<HTMLElement>('[data-node-id="a"] .st__node-drag-handle');
    if (!handle) throw new Error("缺少拖拽抓手");

    const dataTransfer = new FakeDataTransfer();
    fireEvent(handle, dragEvent("dragstart", dataTransfer));

    await waitFor(() =>
      expect(container.querySelector('[data-testid="st-drop-target"]')).toBeTruthy(),
    );
    const targets = container.querySelectorAll<HTMLElement>('[data-testid="st-drop-target"]');
    expect(targets).toHaveLength(1);
    const target = targets[0];
    expect(target.getAttribute("data-st-drop-target")).toBe("main:[2]->Target");
    expect(target.getAttribute("data-kind")).toBe("main");
    expect(target.getAttribute("data-mode")).toBe("move");
    expect(target.querySelector("svg")).toBeTruthy();

    const overEvent = dragEvent("dragover", dataTransfer);
    fireEvent(target, overEvent);
    expect(overEvent.defaultPrevented).toBe(true);
    expect(dataTransfer.dropEffect).toBe("move");
    await waitFor(() => expect(target.getAttribute("data-active")).toBe("true"));

    fireEvent(target, dragEvent("drop", dataTransfer));
    await waitFor(() => expect(onEdit).toHaveBeenCalledTimes(1));
    const editEvent = onEdit.mock.calls[0][0];
    expect(editEvent).toMatchObject({
      type: "move",
      nodeId: "a",
      target: { kind: "main", relation: { edgeIds: ["b->t"] } },
    });
    expect(editEvent.result.ok).toBe(true);
    if (editEvent.result.ok) {
      const pairs = editEvent.result.graph.edges.map((edge) => `${edge.source}->${edge.target}`);
      expect(pairs).toContain("s->b");
      expect(pairs).toContain("b->a");
      expect(pairs).toContain("a->t");
    }
  });

  it("外部拖入时按 enabled 过滤目标、渲染自定义 +，drop 后调用插入事务", async () => {
    const nodes = makeNodes(["s", "a", "t"]);
    const edges = makeEdges([
      ["s", "a"],
      ["a", "t"],
    ]);
    const createNode = vi.fn((_target: unknown, dataTransfer: DataTransfer) =>
      dataTransfer.getData("text/plain") === "new-node"
        ? { id: "x", data: {}, width: 100, height: 40 }
        : null,
    );
    const onEdit =
      vi.fn<(event: { type: string; nodeId: string; result: StDagEditResult }) => void>();
    const { container } = render(
      <StDag
        defaultNodes={nodes}
        defaultEdges={edges}
        nodeTypes={{ card: CardNode }}
        layoutEngine={makeEngine()}
        planarity={alwaysPlanar}
        width={800}
        height={400}
      >
        <NodeDropTargets
          active
          createNode={createNode}
          enabled={(target, mode) =>
            mode === "insert" && target.kind === "main" && target.relation.edgeIds.includes("s->a")
          }
          renderMarker={(target, state) => (
            <div {...state.markerProps}>
              <span data-testid="custom-plus">
                {target.kind}:{state.mode}
              </span>
            </div>
          )}
          onEdit={onEdit}
        />
      </StDag>,
    );

    await waitFor(() =>
      expect(container.querySelector('[data-testid="st-drop-target"]')).toBeTruthy(),
    );
    const targets = container.querySelectorAll<HTMLElement>('[data-testid="st-drop-target"]');
    expect(targets).toHaveLength(1);
    const target = targets[0];
    expect(target.getAttribute("data-st-drop-target")).toBe("main:Source->[1]");
    expect(target.getAttribute("data-mode")).toBe("insert");
    expect(target.querySelector('[data-testid="custom-plus"]')?.textContent).toBe("main:insert");

    const dataTransfer = new FakeDataTransfer();
    dataTransfer.setData("text/plain", "new-node");
    const overEvent = dragEvent("dragover", dataTransfer);
    fireEvent(target, overEvent);
    expect(overEvent.defaultPrevented).toBe(true);
    expect(dataTransfer.dropEffect).toBe("copy");
    expect(createNode).not.toHaveBeenCalled();

    fireEvent(target, dragEvent("drop", dataTransfer));
    expect(createNode).toHaveBeenCalledTimes(1);
    expect(createNode.mock.calls[0][1]).toBe(dataTransfer);

    await waitFor(() => expect(onEdit).toHaveBeenCalledTimes(1));
    const editEvent = onEdit.mock.calls[0][0];
    expect(editEvent).toMatchObject({
      type: "insert",
      nodeId: "x",
      target: {
        kind: "main",

        endpoints: { from: "s", to: "a" },
        relation: { edgeIds: ["s->a"], scope: "edge" },
      },
    });
    expect(editEvent.result.ok).toBe(true);
    if (editEvent.result.ok) {
      const pairs = editEvent.result.graph.edges.map((edge) => `${edge.source}->${edge.target}`);
      expect(pairs).toContain("s->x");
      expect(pairs).toContain("x->a");
      expect(pairs).toContain("a->t");
    }
  });

  it("enabled=false 时不渲染目标", async () => {
    const nodes = makeNodes(["s", "a", "t"]);
    const edges = makeEdges([
      ["s", "a"],
      ["a", "t"],
    ]);
    const { container } = render(
      <StDag
        defaultNodes={nodes}
        defaultEdges={edges}
        nodeTypes={{ card: CardNode }}
        layoutEngine={makeEngine()}
        planarity={alwaysPlanar}
        width={800}
        height={400}
      >
        <NodeDropTargets active enabled={false} createNode={() => null} />
      </StDag>,
    );

    await waitFor(() => expect(container.querySelector('[data-edge-id="a->t"]')).toBeTruthy());
    expect(container.querySelector('[data-testid="st-drop-target"]')).toBeNull();
  });
});
