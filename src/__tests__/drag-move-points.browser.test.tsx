import { fireEvent, render, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";
import { StDag } from "../index";
import type { DropSitesOptions, NodeDropTargetEnabled } from "../index";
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

async function dragNodeTargets(nodeId: string, dropSites?: DropSitesOptions) {
  const view = render(
    <StDag
      fitView
      width={1024}
      height={300}
      defaultNodes={COMPLEX_GRAPH.nodes}
      defaultEdges={COMPLEX_GRAPH.edges}
      movable
      {...(dropSites === undefined ? {} : { dropSites })}
    />,
  );
  try {
    await waitFor(() =>
      expect(view.container.querySelector(`[data-node-id="${nodeId}"]`)).toBeTruthy(),
    );
    await waitFitView();
    const node = view.container.querySelector<HTMLElement>(`[data-node-id="${nodeId}"]`);
    if (!node) throw new Error(`缺少节点 ${nodeId}`);
    const rect = node.getBoundingClientRect();
    const startX = rect.left + rect.width / 2;
    const startY = rect.top + rect.height / 2;
    fireEvent.pointerDown(node, { pointerId: 1, button: 0, clientX: startX, clientY: startY });
    fireEvent.pointerMove(window, { pointerId: 1, clientX: startX + 8, clientY: startY });
    await expect
      .poll(() => view.container.querySelectorAll<HTMLElement>("[data-st-drop-target]").length)
      .toBeGreaterThan(0);
    const size = view.container
      .querySelector<HTMLElement>("[data-st-drag-sites]")
      ?.style.getPropertyValue("--st-site-size");
    return Array.from(view.container.querySelectorAll<HTMLElement>("[data-st-drop-target]")).map(
      (el) => ({
        key: el.dataset.stDropTarget,
        left: Number.parseFloat(el.style.left),
        top: Number.parseFloat(el.style.top),
        size,
      }),
    );
  } finally {
    fireEvent.keyDown(window, { key: "Escape" });
    view.unmount();
  }
}

describe("drag move", () => {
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
          dropSites={{ enabled: enabledAll }}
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

  it("dropSites 缺省等同默认配置并包含分支内串行落点", async () => {
    const defaultTargets = await dragNodeTargets("A");
    const explicitTargets = await dragNodeTargets("A", {
      enabled: ["serial"],
      size: 24,
    });

    expect(defaultTargets).toEqual(explicitTargets);
    expect(defaultTargets.some((target) => target.key?.startsWith("inner:"))).toBe(true);
    expect(
      defaultTargets.every(
        (target) => !target.key?.startsWith("side:") && !target.key?.startsWith("between:"),
      ),
    ).toBe(true);
    expect(defaultTargets.every((target) => target.size === "24px")).toBe(true);
  });

  it("dropSites.styles 转换为 CSS 变量并作用于点位与辅助线默认/激活态", async () => {
    const { container } = render(
      <StDag
        fitView
        width={1024}
        height={300}
        defaultNodes={COMPLEX_GRAPH.nodes}
        defaultEdges={COMPLEX_GRAPH.edges}
        movable
        dropSites={{
          enabled: ["serial", "branch-edge"],
          size: 28,
          options: {
            site: {
              background: "#fff7ed",
              color: "#ea580c",
              active: { background: "#ea580c", color: "#fff" },
            },
            line: {
              color: "#fb923c",
              width: 2,
              dash: "6 4",
              active: { color: "#ea580c", width: 3, dash: "2 2" },
            },
          },
        }}
      />,
    );
    await waitFor(() => expect(container.querySelector('[data-node-id="A"]')).toBeTruthy());
    await waitFitView();
    const node = container.querySelector<HTMLElement>('[data-node-id="A"]')!;
    const nodeRect = node.getBoundingClientRect();
    fireEvent.pointerDown(node, {
      pointerId: 1,
      button: 0,
      clientX: nodeRect.left + nodeRect.width / 2,
      clientY: nodeRect.top + nodeRect.height / 2,
    });
    fireEvent.pointerMove(window, {
      pointerId: 1,
      clientX: nodeRect.left + nodeRect.width / 2 + 8,
      clientY: nodeRect.top + nodeRect.height / 2,
    });
    await expect
      .poll(() => container.querySelectorAll("[data-st-drop-target]").length)
      .toBeGreaterThan(0);
    const marker = container.querySelector<HTMLElement>('[data-st-drop-target^="side:"]')!;
    expect(marker).toBeTruthy();
    const line = marker.parentElement?.querySelector(".st__site-line polyline") as SVGElement;
    const circle = marker.querySelector("circle") as SVGElement;
    const cross = marker.querySelector("path") as SVGElement;
    expect(getComputedStyle(marker).width).toBe("28px");
    expect(getComputedStyle(marker).height).toBe("28px");
    expect(getComputedStyle(circle).fill).toBe("rgb(255, 247, 237)");
    expect(getComputedStyle(circle).stroke).toBe("rgb(234, 88, 12)");
    expect(getComputedStyle(cross).stroke).toBe("rgb(234, 88, 12)");
    expect(getComputedStyle(line).stroke).toBe("rgb(251, 146, 60)");
    expect(getComputedStyle(line).strokeWidth).toBe("2px");
    expect(getComputedStyle(line).strokeDasharray).toBe("6px, 4px");

    const rect = marker.getBoundingClientRect();
    fireEvent.pointerMove(window, {
      pointerId: 1,
      clientX: rect.left + rect.width / 2,
      clientY: rect.top + rect.height / 2,
    });
    await waitFor(() => expect(marker.dataset.active).toBe("true"));
    await waitFor(() => expect(getComputedStyle(circle).fill).toBe("rgb(234, 88, 12)"));
    await waitFor(() => expect(getComputedStyle(circle).stroke).toBe("rgb(234, 88, 12)"));
    await waitFor(() => expect(getComputedStyle(cross).stroke).toBe("rgb(255, 255, 255)"));
    expect(getComputedStyle(line).stroke).toBe("rgb(234, 88, 12)");
    expect(getComputedStyle(line).strokeWidth).toBe("3px");
    expect(getComputedStyle(line).strokeDasharray).toBe("2px, 2px");
    fireEvent.keyDown(window, { key: "Escape" });
  });
});
