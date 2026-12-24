import { describe, expect, it } from "vite-plus/test";
import { createTrunkLayoutEngine } from "../layout/trunk-engine.ts";
import type { StDagLayoutInput } from "../../types/layout.ts";
import type { LayoutStructure } from "../layout/structure.ts";

const structure: LayoutStructure = {
  steps: ["s", [["a"], ["b"]], "t"],
  source: "s",
  sink: "t",
  branchOrder: [],
};

function input(overrides: Partial<StDagLayoutInput> = {}): StDagLayoutInput {
  return {
    nodes: [{ id: "s" }, { id: "a" }, { id: "b" }, { id: "t" }],
    edges: [
      { source: "s", target: "a" },
      { source: "s", target: "b" },
      { source: "a", target: "t" },
      { source: "b", target: "t" },
    ],
    dimensions: new Map([
      ["s", { width: 100, height: 40 }],
      ["a", { width: 100, height: 40 }],
      ["b", { width: 100, height: 40 }],
      ["t", { width: 100, height: 40 }],
    ]),
    options: { direction: "LR", rankGap: 160, nodeGap: 16, crossAlign: "center" },
    ...overrides,
  };
}

describe("createTrunkLayoutEngine", () => {
  it("LR 输出位置、路由、端口与认证状态", () => {
    const result = createTrunkLayoutEngine(structure)(input());
    expect(result.status.certified).toBe(true);
    const s = result.positions.get("s")!;
    const t = result.positions.get("t")!;
    expect(s.x).toBe(0);
    expect(t.x).toBeGreaterThan(s.x);
    expect(result.routes.size).toBe(4);
    expect(result.ports?.["s->a"]?.source.side).toBe("right");
    expect(result.ports?.["s->a"]?.target.side).toBe("left");
  });

  it("RL 会镜像坐标但保持路由与端口语义", () => {
    const lr = createTrunkLayoutEngine(structure)(
      input({ options: { direction: "LR", rankGap: 160, nodeGap: 16, crossAlign: "center" } }),
    );
    const rl = createTrunkLayoutEngine(structure)(
      input({ options: { direction: "RL", rankGap: 160, nodeGap: 16, crossAlign: "center" } }),
    );
    expect(rl.status.certified).toBe(true);
    const lrS = lr.positions.get("s")!;
    const rlS = rl.positions.get("s")!;
    const lrT = lr.positions.get("t")!;
    const rlT = rl.positions.get("t")!;
    expect(lrS.y).toBe(rlS.y);
    expect(lrT.y).toBe(rlT.y);
    // 主轴方向反转：t 在 LR 更靠右，在 RL 更靠左
    expect(lrT.x).toBeGreaterThan(lrS.x);
    expect(rlT.x).toBeLessThan(rlS.x);
    expect(rl.ports?.["s->a"]?.source.side).toBe("left");
    expect(rl.ports?.["s->a"]?.target.side).toBe("right");
  });

  it("TB/BT 使用纵向主干并给出上下端口", () => {
    const tb = createTrunkLayoutEngine(structure)(
      input({ options: { direction: "TB", rankGap: 160, nodeGap: 16, crossAlign: "center" } }),
    );
    const bt = createTrunkLayoutEngine(structure)(
      input({ options: { direction: "BT", rankGap: 160, nodeGap: 16, crossAlign: "center" } }),
    );
    expect(tb.status.certified).toBe(true);
    expect(bt.status.certified).toBe(true);
    expect(tb.positions.get("t")!.y).toBeGreaterThan(tb.positions.get("s")!.y);
    expect(bt.positions.get("t")!.y).toBeLessThan(bt.positions.get("s")!.y);
    expect(tb.ports?.["s->a"]?.source.side).toBe("bottom");
    expect(tb.ports?.["s->a"]?.target.side).toBe("top");
    expect(bt.ports?.["s->a"]?.source.side).toBe("top");
    expect(bt.ports?.["s->a"]?.target.side).toBe("bottom");
  });

  it("缺少节点尺寸时抛错", () => {
    const bad = input({ dimensions: new Map([["s", { width: 100, height: 40 }]]) });
    expect(() => createTrunkLayoutEngine(structure)(bad)).toThrow("st 布局缺少节点尺寸");
  });
});
