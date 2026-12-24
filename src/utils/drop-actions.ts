import type { StDagEditResult, StDagHandle, StDagSite } from "../types/canvas.ts";
import type { StDagNode } from "../types/st.ts";

type SiteEditApi = Pick<
  StDagHandle,
  | "moveNodeToEdge"
  | "moveNodeAfterNode"
  | "moveNodeBeforeNode"
  | "moveNodeToParallelBranch"
  | "moveNodeToParallelAnchor"
  | "insertNodeOnEdge"
  | "insertNodeAfterNode"
  | "insertNodeBeforeNode"
  | "insertParallelBranch"
  | "insertNodeParallelToNode"
>;

/** 把落点映射为移动事务；内置移动与自定义落点 UI 共用同一映射 */
export function moveNodeToSiteWith(
  api: SiteEditApi,
  nodeId: string,
  target: StDagSite,
): Promise<StDagEditResult> {
  if (target.kind === "branch" && target.relation.scope === "branch-inner") {
    const edgeId = target.relation.edgeIds?.[0];
    if (!edgeId) {
      return Promise.resolve({ ok: false, code: "invalid-graph", reason: "分支内落点缺少边" });
    }
    return api.moveNodeToEdge(nodeId, edgeId);
  }
  if (target.kind === "main") {
    if (target.relation.scope === "edge") {
      return api.moveNodeToEdge(nodeId, target.relation.edgeIds[0]);
    }
    if (target.relation.anchorNodeId) {
      return api.moveNodeAfterNode(nodeId, target.relation.anchorNodeId);
    }
    if (typeof target.endpoints.to === "string") {
      return api.moveNodeBeforeNode(nodeId, target.endpoints.to);
    }
    if (typeof target.endpoints.from === "string") {
      return api.moveNodeAfterNode(nodeId, target.endpoints.from);
    }
    return Promise.resolve({
      ok: false,
      code: "invalid-graph",
      reason: "端口落点缺少可定位节点",
    });
  }
  if (target.relation.anchorNodeId) {
    return api.moveNodeToParallelAnchor(
      nodeId,
      target.relation.anchorNodeId,
      target.between[1] ?? 0,
    );
  }
  return api.moveNodeToParallelBranch(
    nodeId,
    target.endpoints.from,
    target.endpoints.to,
    target.between[1] ?? 0,
  );
}

/** 把落点映射为新增事务；外部拖入业务与自定义落点 UI 共用同一映射 */
export function insertNodeAtSiteWith(
  api: SiteEditApi,
  target: StDagSite,
  node: StDagNode,
): Promise<StDagEditResult> {
  if (target.kind === "branch" && target.relation.scope === "branch-inner") {
    const edgeId = target.relation.edgeIds?.[0];
    if (!edgeId) {
      return Promise.resolve({ ok: false, code: "invalid-graph", reason: "分支内落点缺少边" });
    }
    return api.insertNodeOnEdge(edgeId, node);
  }
  if (target.kind === "main") {
    if (target.relation.scope === "edge") {
      return api.insertNodeOnEdge(target.relation.edgeIds[0], node);
    }
    if (target.relation.anchorNodeId) {
      return api.insertNodeAfterNode(target.relation.anchorNodeId, node);
    }
    if (typeof target.endpoints.to === "string") {
      return api.insertNodeBeforeNode(target.endpoints.to, node);
    }
    if (typeof target.endpoints.from === "string") {
      return api.insertNodeAfterNode(target.endpoints.from, node);
    }
    return Promise.resolve({
      ok: false,
      code: "invalid-graph",
      reason: "端口落点缺少可定位节点",
    });
  }
  if (target.relation.anchorNodeId) {
    return api.insertNodeParallelToNode(target.relation.anchorNodeId, node, target.between[1] ?? 0);
  }
  return api.insertParallelBranch(
    target.endpoints.from,
    target.endpoints.to,
    node,
    target.between[1] ?? 0,
  );
}
