import { useCallback, useRef, useState } from "react";
import type { Edge, Graph, Node } from "../types/st.ts";
import { deleteNodes as deleteNodesEdit } from "../utils/editing.ts";
import { collectNodeStructures } from "../utils/node-structure.ts";
import { validateStDag } from "../utils/validate.ts";

export interface StDagStateInitial {
  nodes?: Node[];
  edges?: Edge[];
}

export type StDagSetGraph = (update: Graph | ((previous: Graph) => Graph)) => void;
export type StDagNodeUpdate = Partial<Omit<Node, "id">> | ((node: Node) => Node);

export interface StDagStateResult {
  nodes: Node[];
  edges: Edge[];
  /**
   * 可直接传给 StDag.onGraphChange；也支持外部传入完整图或函数式更新。
   * 提交前校验图合法性，并禁止删除/替换已有 source/target 结构节点。
   */
  setGraph: StDagSetGraph;
  /** 更新单个节点的非 id 字段（如 data/type），保持边与结构不变 */
  updateNode: (nodeId: string, update: StDagNodeUpdate) => void;
  /** 删除一个或多个节点并按 st-dag 删除语义重连剩余图；非法删除抛错且不改状态 */
  removeNodes: (nodeIds: readonly string[]) => void;
}

function assertValidGraph(previous: Graph, next: Graph): void {
  if (!next || !Array.isArray(next.nodes) || !Array.isArray(next.edges)) {
    throw new Error("useStDagState: setGraph 需要包含 nodes 与 edges 的完整图");
  }
  const validation = validateStDag(next);
  if (!validation.ok) {
    const detail = validation.violations.map((item) => item.message).join("；");
    throw new Error(`useStDagState: 非法图更新：${detail}`);
  }
  const previousStructures = collectNodeStructures(previous);
  const nextStructures = collectNodeStructures(next);
  for (const [nodeId, structure] of previousStructures) {
    if (!structure.isSource && !structure.isTarget) continue;
    const nextStructure = nextStructures.get(nodeId);
    if (
      !nextStructure ||
      nextStructure.isSource !== structure.isSource ||
      nextStructure.isTarget !== structure.isTarget
    ) {
      const role = structure.isSource ? "source" : "target";
      throw new Error(`useStDagState: 不允许删除或替换 ${role} 节点 "${nodeId}"`);
    }
  }
}

/** 受控图状态 hook：维护 nodes/edges 快照，setGraph 兼作 StDag.onGraphChange 回调 */
export default function useStDagState(initialData: StDagStateInitial = {}): StDagStateResult {
  const [graph, setState] = useState<Graph>(() => ({
    nodes: initialData.nodes ?? [],
    edges: initialData.edges ?? [],
  }));
  const graphRef = useRef(graph);
  graphRef.current = graph;

  const setGraph = useCallback<StDagSetGraph>((update) => {
    const previous = graphRef.current;
    const next = typeof update === "function" ? update(previous) : update;
    if (next === previous) return;
    if (next.nodes === previous.nodes && next.edges === previous.edges) return;
    assertValidGraph(previous, next);
    const normalized = { nodes: next.nodes, edges: next.edges };
    graphRef.current = normalized;
    setState(normalized);
  }, []);

  const updateNode = useCallback(
    (nodeId: string, update: StDagNodeUpdate) => {
      const current = graphRef.current;
      const node = current.nodes.find((item) => item.id === nodeId);
      if (!node) throw new Error(`useStDagState: 找不到节点 "${nodeId}"`);
      const candidate = typeof update === "function" ? update(node) : { ...node, ...update };
      if (!candidate || candidate.id !== nodeId) {
        throw new Error(`useStDagState: 不允许通过 updateNode 修改节点 id "${nodeId}"`);
      }
      const nextNodes = current.nodes.map((item) => (item.id === nodeId ? candidate : item));
      setGraph({ nodes: nextNodes, edges: current.edges });
    },
    [setGraph],
  );

  const removeNodes = useCallback(
    (nodeIds: readonly string[]) => {
      const ids = [...new Set(nodeIds)];
      if (ids.length === 0) return;
      const current = graphRef.current;
      const structures = collectNodeStructures(current);
      for (const nodeId of ids) {
        const structure = structures.get(nodeId);
        if (structure?.isSource || structure?.isTarget) {
          const role = structure.isSource ? "source" : "target";
          throw new Error(`useStDagState: 不允许删除 ${role} 节点 "${nodeId}"`);
        }
      }
      const outcome = deleteNodesEdit(current.nodes, current.edges, ids);
      if (!outcome.ok) throw new Error(`useStDagState: ${outcome.message}`);
      setGraph({ nodes: outcome.nodes, edges: outcome.edges });
    },
    [setGraph],
  );

  return {
    nodes: graph.nodes,
    edges: graph.edges,
    setGraph,
    updateNode,
    removeNodes,
  };
}
