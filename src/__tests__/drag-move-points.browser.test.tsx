import { render } from "@testing-library/react";
import { StDag, NodeDropTargets } from "../index";
import { describe, expect, it } from "vite-plus/test";
import { COMPLEX_GRAPH } from "../../playground/src/demos/shared";
import "../styles/style.css";

const targetsAll = [
  { key: "edge:Start->A", left: 140, top: 0 },
  { key: "edge:A->B-1", left: 460, top: -26 },
  { key: "edge:A->B-2", left: 460, top: 26 },
  { key: "edge:B-1->j", left: 660, top: -26 },
  { key: "edge:B-2->j", left: 660, top: 26 },
  { key: "edge:j->C1", left: 1020, top: -52 },
  { key: "edge:j->C2-1", left: 1020, top: 0 },
  { key: "edge:j->C3", left: 1020, top: 52 },
  { key: "edge:C2-1->C2-2", left: 1220, top: 0 },
  { key: "edge:C1->D", left: 1320, top: -52 },
  { key: "edge:C2-2->D", left: 1420, top: 0 },
  { key: "edge:C3->D", left: 1320, top: 52 },
  { key: "edge:D->E", left: 1740, top: 0 },
  { key: "edge:E->End", left: 1940, top: 0 },
  { key: "node-out:A", left: 340, top: 0 },
  { key: "node-out:j", left: 840, top: 0 },
  { key: "node-in:D", left: 1540, top: 0 },
  { key: "branch:A:j:0", left: 560, top: -78 },
  { key: "branch:A:j:1", left: 560, top: 0 },
  { key: "branch:A:j:2", left: 560, top: 78 },
  { key: "branch:j:D:0", left: 1220, top: -104 },
  { key: "branch:j:D:1", left: 1220, top: -26 },
  { key: "branch:j:D:2", left: 1220, top: 26 },
  { key: "branch:j:D:3", left: 1220, top: 104 },
  { key: "branch:Start:B-1:0", left: 240, top: -64 },
  { key: "branch:Start:B-1:1", left: 240, top: 64 },
  { key: "branch:C1:E:0", left: 1640, top: -64 },
  { key: "branch:C1:E:1", left: 1640, top: 64 },
  { key: "branch:D:End:0", left: 1840, top: -64 },
  { key: "branch:D:End:1", left: 1840, top: 64 },
];

describe("drag move", () => {
  it("all drag target points", async () => {
    const { container } = render(
      <StDag
        defaultNodes={COMPLEX_GRAPH.nodes}
        defaultEdges={COMPLEX_GRAPH.edges}
        width={800}
        height={400}
        movable
      >
        <NodeDropTargets
          active
          createNode={() => null}
          enabled={["serial", "branch-edge", "branch-middle"]}
        />
      </StDag>,
    );

    await expect
      .poll(() => container.querySelectorAll<HTMLElement>("[data-st-drop-target]").length)
      .toBeGreaterThan(0);

    const targets = Array.from(
      container.querySelectorAll<HTMLElement>("[data-st-drop-target]"),
    ).map((el) => ({
      key: el.dataset.stDropTarget,
      left: Number.parseFloat(el.style.left),
      top: Number.parseFloat(el.style.top),
    }));

    expect(targets).toEqual(targetsAll);
  });

  it.each([
    {
      nodeId: "A",
      exclude: ["edge:Start->A", "branch:Start:B-1:0", "branch:Start:B-1:1", "node-out:A"],
    },
    {
      nodeId: "B-1",
      exclude: ["edge:A->B-1", "edge:B-1->j", "branch:A:j:0", "branch:A:j:1"],
    },
    {
      nodeId: "B-2",
      exclude: ["edge:A->B-2", "edge:B-2->j", "branch:A:j:1", "branch:A:j:2"],
    },
    {
      nodeId: "C1",
      exclude: ["edge:j->C1", "edge:C1->D", "branch:j:D:0", "branch:j:D:1"],
    },
    {
      nodeId: "C2-1",
      exclude: ["edge:j->C2-1", "edge:C2-1->C2-2"],
    },
    {
      nodeId: "C2-2",
      exclude: ["edge:C2-1->C2-2", "edge:C2-2->D"],
    },
    {
      nodeId: "C3",
      exclude: ["edge:j->C3", "edge:C3->D", "branch:j:D:2", "branch:j:D:3"],
    },
    {
      nodeId: "D",
      exclude: ["node-in:D", "branch:C1:E:0", "branch:C1:E:1", "edge:D->E"],
      replace: {
        "edge:C1->D": { key: "node-out:C1", left: 1320, top: -52 },
        "edge:C2-2->D": { key: "node-out:C2-2", left: 1420, top: 0 },
        "edge:C3->D": { key: "node-out:C3", left: 1320, top: 52 },
      },
    },
    {
      nodeId: "E",
      exclude: ["edge:D->E", "edge:E->End", "branch:D:End:0", "branch:D:End:1"],
    },
  ] as Array<{
    nodeId: string;
    exclude: string[];
    replace?: Record<string, { key: string; left: number; top: number }>;
  }>)("move $nodeId drag target points", async ({ nodeId, exclude, replace }) => {
    const { container } = render(
      <StDag
        defaultNodes={COMPLEX_GRAPH.nodes}
        defaultEdges={COMPLEX_GRAPH.edges}
        width={800}
        height={400}
        movable
      >
        <NodeDropTargets
          forceMovingNodeId={nodeId}
          enabled={["serial", "branch-edge", "branch-middle"]}
        />
      </StDag>,
    );

    await expect
      .poll(() => container.querySelectorAll<HTMLElement>("[data-st-drop-target]").length)
      .toBeGreaterThan(0);

    const targets = Array.from(
      container.querySelectorAll<HTMLElement>("[data-st-drop-target]"),
    ).map((el) => ({
      key: el.dataset.stDropTarget,
      left: Number.parseFloat(el.style.left),
      top: Number.parseFloat(el.style.top),
    }));

    const points = targetsAll.flatMap((point) => {
      const replacement = replace?.[point.key];
      if (replacement) return [replacement];
      if (exclude.includes(point.key)) return [];
      return [point];
    });
    expect(targets).toEqual(points);
  });
});
