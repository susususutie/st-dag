import { describe, expect, it } from "vite-plus/test";
import type { StDagEdge, StDagNode } from "../../types/st-dag.ts";
import { getNodeStructure } from "../node-structure.ts";

function graph(
  nodeIds: string[],
  pairs: Array<[string, string]>,
): { nodes: StDagNode[]; edges: StDagEdge[] } {
  return {
    nodes: nodeIds.map((id) => ({ id })),
    edges: pairs.map(([source, target]) => ({ source, target })),
  };
}

describe("getNodeStructure", () => {
  it("返回并行分支节点与源/汇节点的结构信息", () => {
    const value = graph(
      ["s", "a1", "a2", "b", "t"],
      [
        ["s", "a1"],
        ["a1", "a2"],
        ["a2", "t"],
        ["s", "b"],
        ["b", "t"],
      ],
    );
    expect(getNodeStructure(value, "s")).toMatchObject({
      parallel: false,
      branchCount: 0,
      branchIndex: null,
      branchSize: null,
      isSource: true,
      isTarget: false,
      interactive: true,
    });
    expect(getNodeStructure(value, "a1")).toMatchObject({
      parallel: true,
      branchCount: 2,
      branchIndex: 0,
      branchSize: 2,
      isSource: false,
      isTarget: false,
    });
    expect(getNodeStructure(value, "a2")).toMatchObject({
      parallel: true,
      branchCount: 2,
      branchIndex: 0,
      branchSize: 2,
    });
    expect(getNodeStructure(value, "b")).toMatchObject({
      parallel: true,
      branchCount: 2,
      branchIndex: 1,
      branchSize: 1,
    });
    expect(getNodeStructure(value, "t")).toMatchObject({
      isSource: false,
      isTarget: true,
    });
  });

  it("节点不存在或图不满足布局结构时返回 null", () => {
    const value = graph(
      ["s", "a", "t"],
      [
        ["s", "a"],
        ["a", "t"],
        ["s", "t"],
      ],
    );
    expect(getNodeStructure(value, "a")).toBeNull();
    expect(getNodeStructure(graph(["s", "t"], [["s", "t"]]), "missing")).toBeNull();
  });
});
