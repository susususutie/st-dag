import { useCallback, useMemo, useRef } from "react";
import type {
  DeleteEvent,
  EditOutcome,
  EditResult,
  FitViewOptions,
  LayoutSnapshot,
  PositionedNode,
  StDagHandle,
  StDagProps,
} from "../types/canvas.ts";
import type { Viewport } from "../types/general.ts";
import type {
  BranchOrder,
  CrossAlign,
  Dimensions,
  LayoutEngine,
  LayoutStatus,
  MainAlign,
} from "../types/layout.ts";
import type { Direction, Graph, PlanarityChecker } from "../types/st.ts";
import type { ActiveLayout } from "../store/types.ts";
import useLatestRef from "./useLatestRef.ts";
import { validateStDag } from "../utils/validate.ts";
import { insertNodeAtSiteWith, moveNodeToSiteWith } from "../utils/drop-actions.ts";
import {
  deleteNodes as deleteNodesEdit,
  insertNodeAfterNode as insertNodeAfterNodeEdit,
  insertNodeBeforeNode as insertNodeBeforeNodeEdit,
  insertNodeOnEdge as insertNodeOnEdgeEdit,
  insertNodeParallelToNode as insertNodeParallelToNodeEdit,
  insertParallelBranch as insertParallelBranchEdit,
  moveNodeAfterNode as moveNodeAfterNodeEdit,
  moveNodeBeforeNode as moveNodeBeforeNodeEdit,
  moveNodeToEdge as moveNodeToEdgeEdit,
  moveNodeToParallelAnchor as moveNodeToParallelAnchorEdit,
  moveNodeToParallelBranch as moveNodeToParallelBranchEdit,
} from "../utils/editing.ts";
import { collectNodeStructures, createNodeStructureFallback } from "../utils/node-structure.ts";
import { resolveDimensions } from "../utils/nodes.ts";
import { buildLayoutStructure, withBranchInserted } from "../utils/layout/structure.ts";

type StDagBaseHandle = Omit<StDagHandle, "moveNodeToSite" | "insertNodeAtSite">;

export interface UseStDagEditingOptions {
  graphRef: { current: Graph };
  layoutRef: { current: ActiveLayout | null };
  dimensions: ReadonlyMap<string, Dimensions>;
  selectedIdRef: { current: string | null };
  engine: LayoutEngine;
  checker: PlanarityChecker;
  optionsKey: string;
  direction: Direction;
  rankGap: number;
  nodeGap: number;
  crossAlign: CrossAlign;
  mainAlign: MainAlign;
  commitEdit: (graph: Graph, layout: ActiveLayout) => void;
  getPositionedNodes: () => PositionedNode[];
  getGraph: () => Graph;
  getLayoutSnapshot: () => LayoutSnapshot | null;
  clearSelection: () => void;
  handleSelectNode: (id: string) => void;
  fitView: (options?: FitViewOptions) => void;
  zoomIn: () => void;
  zoomOut: () => void;
  getViewport: () => Viewport;
  movable: StDagProps["movable"];
  deletable: StDagProps["deletable"];
  onBeforeDelete?: StDagProps["onBeforeDelete"];
  onDelete?: (event: DeleteEvent) => void;
  onGraphChange?: (graph: Graph) => void;
  onLayoutStatus?: (status: LayoutStatus) => void;
}

/** 编辑事务与命令式 handle：候选图校验、布局、提交/回滚集中在独立 hook */
export default function useStDagEditing({
  graphRef,
  layoutRef,
  dimensions,
  selectedIdRef,
  engine,
  checker,
  optionsKey,
  direction,
  rankGap,
  nodeGap,
  crossAlign,
  mainAlign,
  commitEdit,
  getPositionedNodes,
  getGraph,
  getLayoutSnapshot,
  clearSelection,
  handleSelectNode,
  fitView,
  zoomIn,
  zoomOut,
  getViewport,
  movable,
  deletable,
  onBeforeDelete,
  onDelete,
  onGraphChange,
  onLayoutStatus,
}: UseStDagEditingOptions) {
  const deletableRef = useLatestRef(deletable);
  const onBeforeDeleteRef = useLatestRef(onBeforeDelete);
  const onDeleteRef = useLatestRef(onDelete);
  const movableRef = useLatestRef(movable);
  const onLayoutStatusRef = useLatestRef(onLayoutStatus);
  const onGraphChangeRef = useLatestRef(onGraphChange);
  const handleRef = useRef<StDagHandle | null>(null);

  const performEdit = useCallback(
    async (outcome: EditOutcome, branchOrder?: BranchOrder): Promise<EditResult> => {
      if (!outcome.ok) {
        return { ok: false, code: outcome.code, reason: outcome.message };
      }

      const startGraph = graphRef.current;
      const candidate: Graph = { nodes: outcome.nodes, edges: outcome.edges };
      const candidateValidation = validateStDag(candidate, { planarity: checker });
      if (!candidateValidation.ok) {
        return {
          ok: false,
          code: "invalid-graph",
          reason: "编辑后的图未通过 stDAG 校验",
          validation: candidateValidation,
        };
      }

      try {
        const candidateDimensions = resolveDimensions(candidate.nodes, dimensions);
        if (candidateDimensions.size !== candidate.nodes.length) {
          return {
            ok: false,
            code: "layout-failed",
            reason: "编辑后的图存在未确定尺寸的节点，请先配置 width/height 或等待节点测量完成",
            validation: candidateValidation,
          };
        }
        const result = await engine({
          nodes: candidate.nodes,
          edges: candidate.edges,
          dimensions: candidateDimensions,
          options: { direction, rankGap, nodeGap, crossAlign, mainAlign },
          branchOrder: branchOrder ?? layoutRef.current?.result.branchOrder,
        });

        if (graphRef.current !== startGraph) {
          return { ok: false, code: "graph-changed", reason: "图在布局期间发生变化，编辑已取消" };
        }
        if (!result.status.certified) {
          onLayoutStatusRef.current?.(result.status);
          return {
            ok: false,
            code: "layout-failed",
            reason: result.status.reason ?? "布局结果未通过几何认证",
            validation: candidateValidation,
            layoutStatus: result.status,
          };
        }

        const nextGraph = candidate;
        commitEdit(nextGraph, {
          graph: nextGraph,
          dimensions: candidateDimensions,
          optionsKey,
          engine,
          result,
        });
        onLayoutStatusRef.current?.(result.status);
        onGraphChangeRef.current?.(nextGraph);
        return { ok: true, graph: nextGraph };
      } catch (error) {
        const reason = error instanceof Error ? error.message : String(error);
        const status: LayoutStatus = {
          certified: false,
          reason: `布局引擎执行失败：${reason}`,
        };
        onLayoutStatusRef.current?.(status);
        return {
          ok: false,
          code: "layout-failed",
          reason: status.reason ?? reason,
          validation: candidateValidation,
          layoutStatus: status,
        };
      }
    },
    [
      checker,
      commitEdit,
      crossAlign,
      dimensions,
      direction,
      engine,
      graphRef,
      layoutRef,
      mainAlign,
      nodeGap,
      onGraphChangeRef,
      onLayoutStatusRef,
      optionsKey,
      rankGap,
    ],
  );

  const baseHandle = useMemo<StDagBaseHandle>(
    () => ({
      fitView,
      zoomIn,
      zoomOut,
      getViewport,
      getGraph,
      getNodes: getPositionedNodes,
      getNode: (id) => getPositionedNodes().find((node) => node.id === id),
      getEdges: () => graphRef.current.edges,
      getEdge: (id) =>
        graphRef.current.edges.find((edge) => (edge.id ?? `${edge.source}->${edge.target}`) === id),
      selectNode: (id) => {
        const node = graphRef.current.nodes.find((item) => item.id === id);
        if (!node || node.interactive === false) return false;
        handleSelectNode(id);
        return true;
      },
      clearSelection,
      getLayoutStatus: () => layoutRef.current?.result.status ?? null,
      getLayoutSnapshot,
      insertNodeOnEdge: (edgeId, node) => {
        const current = graphRef.current;
        return performEdit(insertNodeOnEdgeEdit(current.nodes, current.edges, edgeId, node));
      },
      insertNodeAfterNode: (nodeId, node) => {
        const current = graphRef.current;
        return performEdit(insertNodeAfterNodeEdit(current.nodes, current.edges, nodeId, node));
      },
      insertNodeBeforeNode: (nodeId, node) => {
        const current = graphRef.current;
        return performEdit(insertNodeBeforeNodeEdit(current.nodes, current.edges, nodeId, node));
      },
      moveNodeToEdge: (nodeId, edgeId) => {
        const current = graphRef.current;
        const node = current.nodes.find((item) => item.id === nodeId);
        if (!node)
          return Promise.resolve({
            ok: false as const,
            code: "node-not-found" as const,
            reason: `找不到节点 "${nodeId}"`,
          });
        const structure =
          collectNodeStructures(current).get(nodeId) ?? createNodeStructureFallback(node);
        const movableOption = movableRef.current;
        const policy = typeof movableOption === "function" ? movableOption : undefined;
        const blocked =
          node.interactive === false ||
          node.type === "junction" ||
          structure.isSource ||
          structure.isTarget ||
          (policy ? !policy(node, structure) : false);
        if (blocked)
          return Promise.resolve({
            ok: false as const,
            code: "unmovable-node" as const,
            reason: `节点 "${nodeId}" 不允许移动`,
          });
        return performEdit(moveNodeToEdgeEdit(current.nodes, current.edges, nodeId, edgeId));
      },
      moveNodeAfterNode: (nodeId, targetNodeId) => {
        const current = graphRef.current;
        const node = current.nodes.find((item) => item.id === nodeId);
        if (!node)
          return Promise.resolve({
            ok: false as const,
            code: "node-not-found" as const,
            reason: `找不到节点 "${nodeId}"`,
          });
        const structure =
          collectNodeStructures(current).get(nodeId) ?? createNodeStructureFallback(node);
        const movableOption = movableRef.current;
        const policy = typeof movableOption === "function" ? movableOption : undefined;
        const blocked =
          node.interactive === false ||
          node.type === "junction" ||
          structure.isSource ||
          structure.isTarget ||
          (policy ? !policy(node, structure) : false);
        if (blocked)
          return Promise.resolve({
            ok: false as const,
            code: "unmovable-node" as const,
            reason: `节点 "${nodeId}" 不允许移动`,
          });
        return performEdit(
          moveNodeAfterNodeEdit(current.nodes, current.edges, nodeId, targetNodeId),
        );
      },
      moveNodeBeforeNode: (nodeId, targetNodeId) => {
        const current = graphRef.current;
        const node = current.nodes.find((item) => item.id === nodeId);
        if (!node)
          return Promise.resolve({
            ok: false as const,
            code: "node-not-found" as const,
            reason: `找不到节点 "${nodeId}"`,
          });
        const structure =
          collectNodeStructures(current).get(nodeId) ?? createNodeStructureFallback(node);
        const movableOption = movableRef.current;
        const policy = typeof movableOption === "function" ? movableOption : undefined;
        const blocked =
          node.interactive === false ||
          node.type === "junction" ||
          structure.isSource ||
          structure.isTarget ||
          (policy ? !policy(node, structure) : false);
        if (blocked)
          return Promise.resolve({
            ok: false as const,
            code: "unmovable-node" as const,
            reason: `节点 "${nodeId}" 不允许移动`,
          });
        return performEdit(
          moveNodeBeforeNodeEdit(current.nodes, current.edges, nodeId, targetNodeId),
        );
      },
      insertParallelBranch: (sourceId, sinkId, node, branchIndex) => {
        const current = graphRef.current;
        const outcome = insertParallelBranchEdit(
          current.nodes,
          current.edges,
          sourceId,
          sinkId,
          node,
        );
        if (!outcome.ok) return performEdit(outcome);
        const built = buildLayoutStructure(
          { nodes: outcome.nodes, edges: outcome.edges },
          layoutRef.current?.result.branchOrder,
        );
        const branchOrder = built.ok
          ? withBranchInserted(built.structure.branchOrder, node.id, branchIndex)
          : layoutRef.current?.result.branchOrder;
        return performEdit(outcome, branchOrder);
      },
      moveNodeToParallelBranch: (nodeId, sourceId, sinkId, branchIndex) => {
        const current = graphRef.current;
        const node = current.nodes.find((item) => item.id === nodeId);
        if (!node)
          return Promise.resolve({
            ok: false as const,
            code: "node-not-found" as const,
            reason: `找不到节点 "${nodeId}"`,
          });
        const structure =
          collectNodeStructures(current).get(nodeId) ?? createNodeStructureFallback(node);
        const movableOption = movableRef.current;
        const policy = typeof movableOption === "function" ? movableOption : undefined;
        const blocked =
          node.interactive === false ||
          node.type === "junction" ||
          structure.isSource ||
          structure.isTarget ||
          (policy ? !policy(node, structure) : false);
        if (blocked)
          return Promise.resolve({
            ok: false as const,
            code: "unmovable-node" as const,
            reason: `节点 "${nodeId}" 不允许移动`,
          });
        const outcome = moveNodeToParallelBranchEdit(
          current.nodes,
          current.edges,
          nodeId,
          sourceId,
          sinkId,
        );
        if (!outcome.ok) return performEdit(outcome);
        const built = buildLayoutStructure(
          { nodes: outcome.nodes, edges: outcome.edges },
          layoutRef.current?.result.branchOrder,
        );
        const branchOrder = built.ok
          ? withBranchInserted(built.structure.branchOrder, nodeId, branchIndex)
          : layoutRef.current?.result.branchOrder;
        return performEdit(outcome, branchOrder);
      },
      insertNodeParallelToNode: (anchorNodeId, node, branchIndex) => {
        const current = graphRef.current;
        const outcome = insertNodeParallelToNodeEdit(
          current.nodes,
          current.edges,
          anchorNodeId,
          node,
        );
        if (!outcome.ok) return performEdit(outcome);
        const built = buildLayoutStructure(
          { nodes: outcome.nodes, edges: outcome.edges },
          layoutRef.current?.result.branchOrder,
        );
        const branchOrder = built.ok
          ? withBranchInserted(built.structure.branchOrder, node.id, branchIndex)
          : layoutRef.current?.result.branchOrder;
        return performEdit(outcome, branchOrder);
      },
      moveNodeToParallelAnchor: (nodeId, anchorNodeId, branchIndex) => {
        const current = graphRef.current;
        const node = current.nodes.find((item) => item.id === nodeId);
        if (!node)
          return Promise.resolve({
            ok: false as const,
            code: "node-not-found" as const,
            reason: `找不到节点 "${nodeId}"`,
          });
        const structure =
          collectNodeStructures(current).get(nodeId) ?? createNodeStructureFallback(node);
        const movableOption = movableRef.current;
        const policy = typeof movableOption === "function" ? movableOption : undefined;
        const blocked =
          node.interactive === false ||
          node.type === "junction" ||
          structure.isSource ||
          structure.isTarget ||
          (policy ? !policy(node, structure) : false);
        if (blocked)
          return Promise.resolve({
            ok: false as const,
            code: "unmovable-node" as const,
            reason: `节点 "${nodeId}" 不允许移动`,
          });
        const outcome = moveNodeToParallelAnchorEdit(
          current.nodes,
          current.edges,
          nodeId,
          anchorNodeId,
        );
        if (!outcome.ok) return performEdit(outcome);
        const built = buildLayoutStructure(
          { nodes: outcome.nodes, edges: outcome.edges },
          layoutRef.current?.result.branchOrder,
        );
        const branchOrder = built.ok
          ? withBranchInserted(built.structure.branchOrder, nodeId, branchIndex)
          : layoutRef.current?.result.branchOrder;
        return performEdit(outcome, branchOrder);
      },
      deleteNodes: async (nodeIds) => {
        const requestedNodeIds = [...new Set(nodeIds)];
        if (requestedNodeIds.length === 0) return { ok: true, graph: graphRef.current };
        const current = graphRef.current;
        const structures = collectNodeStructures(current);
        let finalIds = requestedNodeIds;
        const beforeDelete = onBeforeDeleteRef.current;
        if (beforeDelete) {
          let resolved: readonly string[];
          try {
            resolved = await beforeDelete({
              nodeIds: requestedNodeIds,
              graph: current,
              nodeStructures: structures,
            });
          } catch (error) {
            return {
              ok: false,
              code: "delete-before-failed",
              reason: error instanceof Error ? error.message : `删除前解析失败：${String(error)}`,
            };
          }
          if (graphRef.current !== current) {
            return {
              ok: false,
              code: "graph-changed",
              reason: "图在删除前解析期间发生变化，删除已取消",
            };
          }
          if (
            !Array.isArray(resolved) ||
            resolved.some((id) => typeof id !== "string" || id.length === 0)
          ) {
            return {
              ok: false,
              code: "delete-before-failed",
              reason: "onBeforeDelete 必须返回非空字符串节点 id 数组",
            };
          }
          finalIds = [...new Set(resolved)];
          if (finalIds.length === 0) return { ok: true, graph: current };
        }

        const deletableOption = deletableRef.current;
        const policy = typeof deletableOption === "function" ? deletableOption : undefined;
        for (const id of finalIds) {
          const node = current.nodes.find((item) => item.id === id);
          if (!node) continue;
          const structure = structures.get(id) ?? createNodeStructureFallback(node);
          if (structure.isSource || structure.isTarget) {
            return {
              ok: false,
              code: "undeletable-node",
              reason: `不允许删除 ${structure.isSource ? "source" : "target"} 节点 "${id}"`,
            };
          }
          if (policy && !policy(node, structure)) {
            return {
              ok: false,
              code: "undeletable-node",
              reason: `业务规则不允许删除节点 "${id}"`,
            };
          }
        }
        const result = await performEdit(deleteNodesEdit(current.nodes, current.edges, finalIds));
        if (
          result.ok &&
          selectedIdRef.current !== null &&
          finalIds.includes(selectedIdRef.current)
        ) {
          clearSelection();
        }
        if (result.ok) {
          const nodes = finalIds
            .map((id) => current.nodes.find((item) => item.id === id))
            .filter((node): node is Graph["nodes"][number] => Boolean(node));
          const remainingPairs = new Set(
            result.graph.edges.map((edge) => `${edge.source}->${edge.target}`),
          );
          const edges = current.edges.filter(
            (edge) => !remainingPairs.has(`${edge.source}->${edge.target}`),
          );
          onDeleteRef.current?.({ nodes, edges });
        }
        return result;
      },
    }),
    [
      clearSelection,
      fitView,
      getGraph,
      getLayoutSnapshot,
      getPositionedNodes,
      getViewport,
      graphRef,
      handleSelectNode,
      layoutRef,
      movableRef,
      deletableRef,
      performEdit,
      selectedIdRef,
      zoomIn,
      zoomOut,
    ],
  );

  const handle = useMemo<StDagHandle>(
    () => ({
      ...baseHandle,
      moveNodeToSite: (nodeId, target) => moveNodeToSiteWith(baseHandle, nodeId, target),
      insertNodeAtSite: (target, node) => insertNodeAtSiteWith(baseHandle, target, node),
    }),
    [baseHandle],
  );
  handleRef.current = handle;

  return { handle, handleRef };
}
