import type { StDagBranchOrder } from "../types/layout.ts";
import type { StDagGraph, StDagNode, StDagNodeStructure } from "../types/st.ts";
import { buildLayoutStructure } from "./layout/structure.ts";

/** 结构信息缺省值：用于图不满足串并联布局结构时保持策略判定与节点 props 一致。 */
export function createNodeStructureFallback(node: StDagNode): StDagNodeStructure {
  return {
    parallel: false,
    branchCount: 0,
    branchIndex: null,
    branchSize: null,
    isSource: false,
    isTarget: false,
    interactive: node.interactive !== false,
  };
}

/** 收集全部节点的结构信息；图不满足串并联布局结构时返回空 Map。 */
export function collectNodeStructures(
  graph: StDagGraph,
  branchOrder?: StDagBranchOrder,
): Map<string, StDagNodeStructure> {
  const result = new Map<string, StDagNodeStructure>();
  const built = buildLayoutStructure(graph, branchOrder);
  if (!built.ok) return result;

  for (const node of graph.nodes) {
    result.set(node.id, {
      ...createNodeStructureFallback(node),
      isSource: built.structure.source === node.id,
      isTarget: built.structure.sink === node.id,
    });
  }

  for (const step of built.structure.steps) {
    if (typeof step === "string") continue;
    for (let branchIndex = 0; branchIndex < step.length; branchIndex++) {
      const path = step[branchIndex];
      for (const id of path) {
        const base = result.get(id);
        if (!base) continue;
        result.set(id, {
          ...base,
          parallel: true,
          branchCount: step.length,
          branchIndex,
          branchSize: path.length,
        });
      }
    }
  }

  return result;
}

/** 读取节点在图结构中的位置信息；节点不存在或图不满足布局结构时返回 null。 */
export function getNodeStructure(
  graph: StDagGraph,
  nodeId: string,
  branchOrder?: StDagBranchOrder,
): StDagNodeStructure | null {
  return collectNodeStructures(graph, branchOrder).get(nodeId) ?? null;
}
