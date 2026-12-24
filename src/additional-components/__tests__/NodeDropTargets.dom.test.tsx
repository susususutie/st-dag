import { fireEvent, render, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";
import NodeDropTargets from "../NodeDropTargets.tsx";
import NodeDragHandle from "../../components/Nodes/NodeDragHandle.tsx";
import useInsertionTargets from "../../hooks/useInsertionTargets.ts";
import useStDag from "../../hooks/useStDag.ts";
import type {
  NodeDropTargetEnabled,
  StDagEditResult,
  StDagNodeProps,
  StDagSite,
} from "../../types/canvas.ts";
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

function CardNode({ id, movable, moveSource }: StDagNodeProps) {
  return (
    <div>
      <span>{id}</span>
      {movable && moveSource === "handle" && <NodeDragHandle nodeId={id} />}
    </div>
  );
}

function makeNodes(ids: string[]): StDagNode[] {
  return ids.map((id) => ({ id, type: "card", data: {}, width: 100, height: 40 }));
}

function makeEdges(pairs: Array<[string, string]>): StDagEdge[] {
  return pairs.map(([source, target]) => ({ source, target }));
}

interface InsertEditEvent {
  type: "insert";
  target: StDagSite;
  nodeId: string;
  result: StDagEditResult;
}

interface ExternalInsertHarnessProps {
  active: boolean;
  enabled?: NodeDropTargetEnabled;
  createNode: (dataTransfer: DataTransfer) => StDagNode | null;
  onEdit?: (event: InsertEditEvent) => void;
  renderMarker?: Parameters<typeof NodeDropTargets>[0]["renderMarker"];
}

/** 业务侧外部拖入：hook 计算落点，NodeDropTargets 只负责显示与事件转发 */
function ExternalInsertHarness({
  active,
  enabled,
  createNode,
  onEdit,
  renderMarker,
}: ExternalInsertHarnessProps) {
  const dag = useStDag();
  const sites = useInsertionTargets(active, { enabled });
  return (
    <NodeDropTargets
      sites={sites}
      mode="insert"
      enabled={enabled}
      renderMarker={renderMarker}
      onSiteDrop={(event, site) => {
        const node = createNode(event.dataTransfer);
        if (!node) return;
        void dag.insertNodeAtSite(site, node).then((result) => {
          onEdit?.({ type: "insert", target: site, nodeId: node.id, result });
        });
      }}
    />
  );
}

describe("NodeDropTargets", () => {
  it("外部拖入：业务提供落点并提交插入事务，组件只显示目标与悬停状态", async () => {
    const nodes = makeNodes(["s", "a", "b", "t"]);
    const edges = makeEdges([
      ["s", "a"],
      ["a", "b"],
      ["b", "t"],
    ]);
    const createNode = vi.fn((dataTransfer: DataTransfer) =>
      dataTransfer.getData("text/plain") === "new-node"
        ? { id: "x", data: {}, width: 100, height: 40 }
        : null,
    );
    const onEdit = vi.fn<(event: InsertEditEvent) => void>();
    const firstEdgeOnly = (target: { kind: string; relation: { edgeIds: string[] } }) =>
      target.kind === "main" && target.relation.edgeIds.includes("s->a");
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
        <ExternalInsertHarness
          active
          enabled={firstEdgeOnly as NodeDropTargetEnabled}
          createNode={createNode}
          onEdit={onEdit}
          renderMarker={(target, state) => (
            <div {...state.markerProps}>
              <span data-testid="custom-plus">
                {target.kind}:{state.mode}
              </span>
            </div>
          )}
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
    expect(target.getAttribute("data-kind")).toBe("main");
    expect(target.getAttribute("data-mode")).toBe("insert");
    expect(target.querySelector('[data-testid="custom-plus"]')?.textContent).toBe("main:insert");
    expect(target.querySelector("svg")).toBeNull();

    const dataTransfer = new FakeDataTransfer();
    dataTransfer.setData("text/plain", "new-node");
    const overEvent = dragEvent("dragover", dataTransfer);
    fireEvent(target, overEvent);
    expect(overEvent.defaultPrevented).toBe(true);
    expect(dataTransfer.dropEffect).toBe("copy");
    await waitFor(() => expect(target.getAttribute("data-active")).toBe("true"));
    expect(createNode).not.toHaveBeenCalled();

    const leaveEvent = dragEvent("dragleave", dataTransfer, { relatedTarget: document.body });
    fireEvent(target, leaveEvent);
    await waitFor(() => expect(target.getAttribute("data-active")).toBe("false"));

    fireEvent(target, dragEvent("dragover", dataTransfer));
    await waitFor(() => expect(target.getAttribute("data-active")).toBe("true"));
    fireEvent(target, dragEvent("drop", dataTransfer));
    expect(createNode).toHaveBeenCalledTimes(1);
    expect(createNode.mock.calls[0][0]).toBe(dataTransfer);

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
      expect(pairs).toContain("a->b");
      expect(pairs).toContain("b->t");
      expect(pairs).not.toContain("s->a");
    }
  });

  it("按 enabled 过滤目标，createNode 返回 null 时忽略 drop", async () => {
    const nodes = makeNodes(["s", "a", "t"]);
    const edges = makeEdges([
      ["s", "a"],
      ["a", "t"],
    ]);
    const createNode = vi.fn(() => null);
    const onEdit = vi.fn();
    const enabled = (target: { kind: string; relation: { edgeIds: string[] } }, mode: string) =>
      mode === "insert" && target.kind === "main" && target.relation.edgeIds.includes("s->a");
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
        <ExternalInsertHarness
          active
          enabled={enabled as NodeDropTargetEnabled}
          createNode={createNode}
          onEdit={onEdit}
        />
      </StDag>,
    );

    await waitFor(() =>
      expect(container.querySelector('[data-testid="st-drop-target"]')).toBeTruthy(),
    );
    const targets = container.querySelectorAll<HTMLElement>('[data-testid="st-drop-target"]');
    expect(targets).toHaveLength(1);
    expect(targets[0].getAttribute("data-st-drop-target")).toBe("main:Source->[1]");

    const dataTransfer = new FakeDataTransfer();
    dataTransfer.setData("text/plain", "other");
    fireEvent(targets[0], dragEvent("drop", dataTransfer));
    expect(createNode).toHaveBeenCalledTimes(1);
    expect(onEdit).not.toHaveBeenCalled();
  });

  it("active=false 或 enabled=false 时不渲染目标", async () => {
    const nodes = makeNodes(["s", "a", "t"]);
    const edges = makeEdges([
      ["s", "a"],
      ["a", "t"],
    ]);
    const { container, rerender } = render(
      <StDag
        defaultNodes={nodes}
        defaultEdges={edges}
        nodeTypes={{ card: CardNode }}
        layoutEngine={makeEngine()}
        planarity={alwaysPlanar}
        width={800}
        height={400}
      >
        <ExternalInsertHarness active={false} enabled={false} createNode={() => null} />
      </StDag>,
    );

    await waitFor(() => expect(container.querySelector('[data-edge-id="a->t"]')).toBeTruthy());
    expect(container.querySelector('[data-testid="st-drop-target"]')).toBeNull();

    rerender(
      <StDag
        defaultNodes={nodes}
        defaultEdges={edges}
        nodeTypes={{ card: CardNode }}
        layoutEngine={makeEngine()}
        planarity={alwaysPlanar}
        width={800}
        height={400}
      >
        <ExternalInsertHarness active enabled={false} createNode={() => null} />
      </StDag>,
    );
    await waitFor(() => expect(container.querySelector('[data-edge-id="a->t"]')).toBeTruthy());
    expect(container.querySelector('[data-testid="st-drop-target"]')).toBeNull();
  });
});
