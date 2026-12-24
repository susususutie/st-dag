import { fireEvent, render, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";
import { StDag, NodeDropTargets, useInsertionTargets } from "../index";
import type { NodeDropTargetEnabled } from "../index";
import { COMPLEX_GRAPH } from "../../playground/src/demos/shared";
import "../styles/style.css";
import { saveScreenshot, waitFitView } from "./_helper.ts";

const targetsAll = [
  { key: "main:Source->[1]", left: 140, top: 0 },
  { key: "main:[1]->[2]", left: 340, top: 0 },
  { key: "main:[2]->[3]", left: 840, top: 0 },
  { key: "main:[3]->[4]", left: 1540, top: 0 },
  { key: "main:[4]->[5]", left: 1740, top: 0 },
  { key: "main:[5]->Target", left: 1940, top: 0 },
  { key: "side:[1]:start", left: 240, top: -64 },
  { key: "side:[1]:end", left: 240, top: 64 },
  { key: "side:[2]:start", left: 560, top: -78 },
  { key: "side:[2]:end", left: 560, top: 78 },
  { key: "side:[3]:start", left: 1220, top: -104 },
  { key: "side:[3]:end", left: 1220, top: 104 },
  { key: "side:[4]:start", left: 1640, top: -64 },
  { key: "side:[4]:end", left: 1640, top: 64 },
  { key: "side:[5]:start", left: 1840, top: -64 },
  { key: "side:[5]:end", left: 1840, top: 64 },
  { key: "between:[2]:[b0]->[b1]", left: 560, top: 0 },
  { key: "between:[3]:[b0]->[b1]", left: 1220, top: -26 },
  { key: "between:[3]:[b1]->[b2]", left: 1220, top: 26 },
  { key: "inner:[2]:[b0]:fork->[n0]", left: 460, top: -26 },
  { key: "inner:[2]:[b0]:[n0]->join", left: 660, top: -26 },
  { key: "inner:[2]:[b1]:fork->[n0]", left: 460, top: 26 },
  { key: "inner:[2]:[b1]:[n0]->join", left: 660, top: 26 },
  { key: "inner:[3]:[b0]:fork->[n0]", left: 1020, top: -52 },
  { key: "inner:[3]:[b0]:[n0]->join", left: 1320, top: -52 },
  { key: "inner:[3]:[b1]:fork->[n0]", left: 1020, top: 0 },
  { key: "inner:[3]:[b1]:[n0]->[n1]", left: 1220, top: 0 },
  { key: "inner:[3]:[b1]:[n1]->join", left: 1420, top: 0 },
  { key: "inner:[3]:[b2]:fork->[n0]", left: 1020, top: 52 },
  { key: "inner:[3]:[b2]:[n0]->join", left: 1320, top: 52 },
];

// 预期值由当前 getInsertionSites/getMoveSites 在浏览器默认布局下输出（坐标来自实测）。
// 各节点移动目标均为 targetsAll 的子集（无额外点位），用排除集过滤表达。
const excludedByNode: Record<string, string[]> = {
  A: ["main:Source->[1]", "main:[1]->[2]", "side:[1]:start", "side:[1]:end"],
  "B-1": [
    "inner:[2]:[b0]:fork->[n0]",
    "inner:[2]:[b0]:[n0]->join",
    "side:[2]:start",
    "between:[2]:[b0]->[b1]",
  ],
  "B-2": [
    "inner:[2]:[b1]:fork->[n0]",
    "inner:[2]:[b1]:[n0]->join",
    "between:[2]:[b0]->[b1]",
    "side:[2]:end",
  ],
  C1: [
    "inner:[3]:[b0]:fork->[n0]",
    "inner:[3]:[b0]:[n0]->join",
    "side:[3]:start",
    "between:[3]:[b0]->[b1]",
  ],
  "C2-1": ["inner:[3]:[b1]:fork->[n0]", "inner:[3]:[b1]:[n0]->[n1]"],
  "C2-2": ["inner:[3]:[b1]:[n0]->[n1]", "inner:[3]:[b1]:[n1]->join"],
  C3: [
    "inner:[3]:[b2]:fork->[n0]",
    "inner:[3]:[b2]:[n0]->join",
    "between:[3]:[b1]->[b2]",
    "side:[3]:end",
  ],
  D: ["main:[3]->[4]", "main:[4]->[5]", "side:[4]:start", "side:[4]:end"],
  E: ["main:[4]->[5]", "main:[5]->Target", "side:[5]:start", "side:[5]:end"],
};

const enabledAll: NodeDropTargetEnabled = ["serial", "branch-edge", "branch-middle"];

/** 外部拖入新增的落点显示：业务侧提供激活状态，画布提供落点源与共用显示组件 */
function InsertTargets({ enabled }: { enabled: NodeDropTargetEnabled }) {
  const sites = useInsertionTargets(true, { enabled });
  return <NodeDropTargets sites={sites} mode="insert" enabled={enabled} />;
}

describe("drag move", () => {
  it("all drag target points", async () => {
    const { container } = render(
      <StDag
        fitView
        width={1024}
        height={300}
        defaultNodes={COMPLEX_GRAPH.nodes}
        defaultEdges={COMPLEX_GRAPH.edges}
      >
        <InsertTargets enabled={enabledAll} />
      </StDag>,
    );

    await expect
      .poll(() => container.querySelectorAll<HTMLElement>("[data-st-drop-target]").length)
      .toBeGreaterThan(0);
    await waitFitView();
    await saveScreenshot();

    const targets = Array.from(
      container.querySelectorAll<HTMLElement>("[data-st-drop-target]"),
    ).map((el) => ({
      key: el.dataset.stDropTarget,
      left: Number.parseFloat(el.style.left),
      top: Number.parseFloat(el.style.top),
    }));

    expect(targets).toEqual(targetsAll);
  });

  it.each(Object.entries(excludedByNode))(
    "move %s drag target points",
    async (nodeId, excludedKeys) => {
      const excluded = new Set(excludedKeys);
      const { container } = render(
        <StDag
          fitView
          width={1024}
          height={300}
          defaultNodes={COMPLEX_GRAPH.nodes}
          defaultEdges={COMPLEX_GRAPH.edges}
          movable
          moveSites={{ enabled: enabledAll }}
        />,
      );
      await waitFor(() =>
        expect(container.querySelector(`[data-node-id="${nodeId}"]`)).toBeTruthy(),
      );
      await waitFitView();
      const node = container.querySelector<HTMLElement>(`[data-node-id="${nodeId}"]`);
      if (!node) throw new Error(`缺少节点 ${nodeId}`);
      const rect = node.getBoundingClientRect();
      const startX = rect.left + rect.width / 2;
      const startY = rect.top + rect.height / 2;
      fireEvent.pointerDown(node, { pointerId: 1, button: 0, clientX: startX, clientY: startY });
      fireEvent.pointerMove(window, { pointerId: 1, clientX: startX + 8, clientY: startY });

      await expect
        .poll(() => container.querySelectorAll<HTMLElement>("[data-st-drop-target]").length)
        .toBeGreaterThan(0);
      await saveScreenshot();

      const targets = Array.from(
        container.querySelectorAll<HTMLElement>("[data-st-drop-target]"),
      ).map((el) => ({
        key: el.dataset.stDropTarget,
        left: Number.parseFloat(el.style.left),
        top: Number.parseFloat(el.style.top),
      }));

      expect(targets).toEqual(targetsAll.filter((p) => !excluded.has(p.key)));
      fireEvent.keyDown(window, { key: "Escape" });
    },
  );
});
