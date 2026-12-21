import { buildLayoutStructure, stepsToEdges } from "./layout/structure.ts";
import type { LayoutStep } from "./layout/structure.ts";
import type { StDagEdge, StDagNode } from "../types/st-dag.ts";
import type { StDagEditFailureCode, StDagEditOutcome } from "../types/canvas.ts";

/** 边 id 与 validateStDag 的默认规则保持一致 */
export function getEdgeId(edge: StDagEdge): string {
  return edge.id ?? `${edge.source}->${edge.target}`;
}

function failure(code: StDagEditFailureCode, message: string): StDagEditOutcome {
  return { ok: false, code, message };
}

function pairKey(source: string, target: string): string {
  return `${source}->${target}`;
}

function collectPairs(edges: StDagEdge[]): Set<string> {
  return new Set(edges.map((edge) => pairKey(edge.source, edge.target)));
}

/**
 * 把边 u->v 拆成 u->new->v。
 *
 * 不做整图校验与布局；自环、重复边、重复节点等局部冲突在此拒绝。
 * shortcut: 拆分出的两条边使用默认 id，不继承原边 data，接入边编辑 UI 时再约定归属。
 */
export function insertNodeOnEdge(
  nodes: StDagNode[],
  edges: StDagEdge[],
  edgeId: string,
  node: StDagNode,
): StDagEditOutcome {
  if (nodes.some((item) => item.id === node.id)) {
    return failure("duplicate-node-id", `节点 id "${node.id}" 已存在`);
  }

  const targetIndex = edges.findIndex((edge) => getEdgeId(edge) === edgeId);
  if (targetIndex < 0) {
    return failure("edge-not-found", `找不到边 "${edgeId}"`);
  }

  const target = edges[targetIndex];
  if (target.source === target.target) {
    return failure("self-loop", `边 "${edgeId}" 是自环，不能插入节点`);
  }
  if (target.source === node.id || target.target === node.id) {
    return failure("self-loop", `节点 id "${node.id}" 与目标边端点冲突`);
  }

  const pairs = collectPairs(edges);
  const nextPairs = [
    [target.source, node.id],
    [node.id, target.target],
  ] as const;
  for (const [source, nextTarget] of nextPairs) {
    if (source === nextTarget) {
      return failure("self-loop", "插入节点会产生自环");
    }
    if (pairs.has(pairKey(source, nextTarget))) {
      return failure("duplicate-edge", `插入节点会产生重复边 "${pairKey(source, nextTarget)}"`);
    }
  }

  const remaining = edges.filter((_, index) => index !== targetIndex);
  return {
    ok: true,
    nodes: [...nodes, node],
    edges: [
      ...remaining,
      { source: target.source, target: node.id },
      { source: node.id, target: target.target },
    ],
  };
}

/**
 * 在节点扇出点后插入节点：拆开该节点全部出边，改为 nodeId->new->原后继。
 *
 * shortcut: 重连出的边使用默认 id、不继承原边 data，与 insertNodeOnEdge 保持一致。
 */
export function insertNodeAfterNode(
  nodes: StDagNode[],
  edges: StDagEdge[],
  nodeId: string,
  node: StDagNode,
): StDagEditOutcome {
  if (nodes.some((item) => item.id === node.id)) {
    return failure("duplicate-node-id", `节点 id "${node.id}" 已存在`);
  }
  if (!nodes.some((item) => item.id === nodeId)) {
    return failure("node-not-found", `找不到节点 "${nodeId}"`);
  }
  const outgoing = edges.filter((edge) => edge.source === nodeId);
  if (outgoing.length === 0) {
    return failure("no-outgoing-edge", `节点 "${nodeId}" 没有出边，不能在扇出后插入`);
  }

  const remaining = edges.filter((edge) => edge.source !== nodeId);
  return {
    ok: true,
    nodes: [...nodes, node],
    edges: [
      ...remaining,
      { source: nodeId, target: node.id },
      ...outgoing.map((edge) => ({ source: node.id, target: edge.target })),
    ],
  };
}

/**
 * 在节点扇入点前插入节点：拆开该节点全部入边，改为原前驱->new->nodeId。
 *
 * shortcut: 重连出的边使用默认 id、不继承原边 data，与 insertNodeOnEdge 保持一致。
 */
export function insertNodeBeforeNode(
  nodes: StDagNode[],
  edges: StDagEdge[],
  nodeId: string,
  node: StDagNode,
): StDagEditOutcome {
  if (nodes.some((item) => item.id === node.id)) {
    return failure("duplicate-node-id", `节点 id "${node.id}" 已存在`);
  }
  if (!nodes.some((item) => item.id === nodeId)) {
    return failure("node-not-found", `找不到节点 "${nodeId}"`);
  }
  const incoming = edges.filter((edge) => edge.target === nodeId);
  if (incoming.length === 0) {
    return failure("no-incoming-edge", `节点 "${nodeId}" 没有入边，不能在扇入前插入`);
  }

  const remaining = edges.filter((edge) => edge.target !== nodeId);
  return {
    ok: true,
    nodes: [...nodes, node],
    edges: [
      ...remaining,
      ...incoming.map((edge) => ({ source: edge.source, target: node.id })),
      { source: node.id, target: nodeId },
    ],
  };
}

const JUNCTION_NODE_PREFIX = "__st_dag_junction_";
const JUNCTION_NODE_SIZE = 1;

function createJunctionNode(id: string): StDagNode {
  return {
    id,
    type: "junction",
    data: {},
    width: JUNCTION_NODE_SIZE,
    height: JUNCTION_NODE_SIZE,
    interactive: false,
  };
}

/**
 * 从布局用的串并联结构重连剩余图：并行分支内删除节点按分支内折叠处理，
 * 整条分支被删空时移除该分支；并行组只剩一条分支时展开为串行链。
 * 删除中间串行节点后若两个并行组相邻，用空白 junction 隔离以维持可布局结构。
 */
function deleteNodesByStructure(
  nodes: StDagNode[],
  edges: StDagEdge[],
  removedIds: Set<string>,
  steps: LayoutStep[],
): StDagEditOutcome {
  const usedIds = new Set(nodes.map((node) => node.id));
  const addedNodes: StDagNode[] = [];
  let junctionIndex = 1;
  const addJunction = (): string => {
    let id = "";
    do {
      id = `${JUNCTION_NODE_PREFIX}${junctionIndex}`;
      junctionIndex += 1;
    } while (usedIds.has(id));
    usedIds.add(id);
    addedNodes.push(createJunctionNode(id));
    return id;
  };

  const nextSteps: LayoutStep[] = [];
  for (const step of steps) {
    if (typeof step === "string") {
      if (!removedIds.has(step)) nextSteps.push(step);
      continue;
    }

    const branches = step
      .map((path) => path.filter((id) => !removedIds.has(id)))
      .filter((path) => path.length > 0);
    if (branches.length >= 2) {
      nextSteps.push(branches);
    } else if (branches.length === 1) {
      nextSteps.push(...branches[0]);
    }
  }

  // 当前分解只支持一层并行组；中间节点被删除后若两个并行组相邻，用空白 junction 隔开。
  for (let index = 1; index < nextSteps.length; index++) {
    const previous = nextSteps[index - 1];
    const current = nextSteps[index];
    if (typeof previous !== "string" && typeof current !== "string") {
      nextSteps.splice(index, 0, addJunction());
      index += 1;
    }
  }

  const generatedPairs = stepsToEdges(nextSteps);
  const expectedPairs = new Set<string>();
  for (const edge of generatedPairs) {
    if (edge.source === edge.target) return failure("self-loop", "删除节点会产生自环");
    const pair = pairKey(edge.source, edge.target);
    if (expectedPairs.has(pair)) {
      return failure("duplicate-edge", `删除节点会产生重复边 "${pair}"`);
    }
    expectedPairs.add(pair);
  }

  const nextEdges = edges.filter((edge) => {
    if (removedIds.has(edge.source) || removedIds.has(edge.target)) return false;
    return expectedPairs.has(pairKey(edge.source, edge.target));
  });
  const presentPairs = new Set(nextEdges.map((edge) => pairKey(edge.source, edge.target)));
  for (const edge of generatedPairs) {
    const pair = pairKey(edge.source, edge.target);
    if (presentPairs.has(pair)) continue;
    presentPairs.add(pair);
    nextEdges.push({ source: edge.source, target: edge.target });
  }

  const nextNodes = nodes.filter((node) => !removedIds.has(node.id));
  nextNodes.push(...addedNodes);
  return { ok: true, nodes: nextNodes, edges: nextEdges };
}

/** 布局结构之外的兼容重连：按被删连通块的整体边界重连。 */
function deleteNodesByBoundary(
  nodes: StDagNode[],
  edges: StDagEdge[],
  removedIds: Set<string>,
): StDagEditOutcome {
  const adjacency = new Map<string, string[]>();
  for (const id of removedIds) adjacency.set(id, []);
  for (const edge of edges) {
    if (removedIds.has(edge.source) && removedIds.has(edge.target)) {
      adjacency.get(edge.source)?.push(edge.target);
      adjacency.get(edge.target)?.push(edge.source);
    }
  }

  const nextNodes = nodes.filter((node) => !removedIds.has(node.id));
  const nextEdges = edges.filter(
    (edge) => !removedIds.has(edge.source) && !removedIds.has(edge.target),
  );
  const pairs = collectPairs(nextEdges);
  const usedIds = new Set(nodes.map((node) => node.id));
  let junctionIndex = 1;

  const addEdge = (source: string, target: string): StDagEditOutcome | null => {
    if (source === target) return failure("self-loop", "删除节点会产生自环");
    const pair = pairKey(source, target);
    if (pairs.has(pair)) {
      return failure("duplicate-edge", `删除节点会产生重复边 "${pair}"`);
    }
    pairs.add(pair);
    nextEdges.push({ source, target });
    return null;
  };

  const visited = new Set<string>();
  for (const startId of removedIds) {
    if (visited.has(startId)) continue;
    const component = new Set<string>();
    const queue = [startId];
    visited.add(startId);
    while (queue.length > 0) {
      const current = queue.shift()!;
      component.add(current);
      for (const next of adjacency.get(current) ?? []) {
        if (visited.has(next)) continue;
        visited.add(next);
        queue.push(next);
      }
    }

    const predecessors = new Set<string>();
    const successors = new Set<string>();
    for (const edge of edges) {
      if (
        component.has(edge.target) &&
        removedIds.has(edge.target) &&
        !removedIds.has(edge.source)
      ) {
        predecessors.add(edge.source);
      }
      if (
        component.has(edge.source) &&
        removedIds.has(edge.source) &&
        !removedIds.has(edge.target)
      ) {
        successors.add(edge.target);
      }
    }
    if (predecessors.size === 0 || successors.size === 0) {
      return failure("undeletable-node", "被删除节点缺少可重连的前驱或后继");
    }

    if (predecessors.size > 1 && successors.size > 1) {
      let junctionId = "";
      do {
        junctionId = `${JUNCTION_NODE_PREFIX}${junctionIndex}`;
        junctionIndex += 1;
      } while (usedIds.has(junctionId));
      usedIds.add(junctionId);
      nextNodes.push(createJunctionNode(junctionId));
      for (const predecessor of predecessors) {
        const error = addEdge(predecessor, junctionId);
        if (error) return error;
      }
      for (const successor of successors) {
        const error = addEdge(junctionId, successor);
        if (error) return error;
      }
    } else {
      for (const predecessor of predecessors) {
        for (const successor of successors) {
          const error = addEdge(predecessor, successor);
          if (error) return error;
        }
      }
    }
  }

  return { ok: true, nodes: nextNodes, edges: nextEdges };
}

/**
 * 删除节点并按剩余图重连边界。
 *
 * 链式节点折叠为 pred->succ；单侧多分支（纯分叉/纯汇合）直接重连；
 * 并行分支删空时移除分支，并行组只剩一条分支时合并为串行；
 * 多入多出的串行节点替换为不可交互的空白 junction 节点以维持布局。
 * 普通节点默认可删（含源/汇，由事务校验结果兜底）；是否允许删除可由业务另设规则。
 * 批量删除按整体结果计算，不做中间态校验。
 */
export function deleteNodes(
  nodes: StDagNode[],
  edges: StDagEdge[],
  nodeIds: string[],
): StDagEditOutcome {
  const removedIds = new Set(nodeIds);
  if (removedIds.size === 0) return { ok: true, nodes, edges };

  const existingIds = new Set(nodes.map((node) => node.id));
  for (const id of removedIds) {
    if (!existingIds.has(id)) return failure("node-not-found", `找不到节点 "${id}"`);
  }
  for (const node of nodes) {
    if (!removedIds.has(node.id)) continue;
    if (node.interactive === false) {
      return failure("undeletable-node", `节点 "${node.id}" 是不可交互节点，不能删除`);
    }
  }
  if (removedIds.size === nodes.length) {
    return failure("undeletable-node", "不能删除全部节点");
  }

  const built = buildLayoutStructure({ nodes, edges });
  if (built.ok) {
    return deleteNodesByStructure(nodes, edges, removedIds, built.structure.steps);
  }
  return deleteNodesByBoundary(nodes, edges, removedIds);
}

/**
 * 把链式节点从原位置摘下并插入到目标边。
 *
 * 仅允许入度=出度=1 的节点：先修复 predecessor->successor，再拆目标边。
 * 不做整图校验与布局；失败时返回原因，调用方保持原图。
 */
export function moveNodeToEdge(
  nodes: StDagNode[],
  edges: StDagEdge[],
  nodeId: string,
  edgeId: string,
): StDagEditOutcome {
  const node = nodes.find((item) => item.id === nodeId);
  if (!node) return failure("node-not-found", `找不到节点 "${nodeId}"`);
  const target = edges.find((edge) => getEdgeId(edge) === edgeId);
  if (!target) return failure("edge-not-found", `找不到目标边 "${edgeId}"`);
  if (target.source === target.target) {
    return failure("self-loop", `目标边 "${edgeId}" 是自环`);
  }
  if (target.source === nodeId || target.target === nodeId) {
    return failure("incident-edge", `目标边 "${edgeId}" 与待移动节点相邻`);
  }

  const incoming = edges.filter((edge) => edge.target === nodeId);
  const outgoing = edges.filter((edge) => edge.source === nodeId);
  if (incoming.length !== 1 || outgoing.length !== 1) {
    const detached = deleteNodes(nodes, edges, [nodeId]);
    if (!detached.ok) return detached;
    return insertNodeOnEdge(detached.nodes, detached.edges, edgeId, node);
  }

  const incomingEdge = incoming[0];
  const outgoingEdge = outgoing[0];
  const incomingIndex = edges.indexOf(incomingEdge);
  const outgoingIndex = edges.indexOf(outgoingEdge);
  const targetIndex = edges.indexOf(target);
  const base = edges.filter(
    (_, index) => index !== incomingIndex && index !== outgoingIndex && index !== targetIndex,
  );

  const repaired: StDagEdge = { source: incomingEdge.source, target: outgoingEdge.target };
  if (repaired.source === repaired.target) {
    return failure("self-loop", "修复原位置会产生自环");
  }

  const pairs = collectPairs(base);
  if (pairs.has(pairKey(repaired.source, repaired.target))) {
    return failure(
      "duplicate-edge",
      `修复原位置会产生重复边 "${pairKey(repaired.source, repaired.target)}"`,
    );
  }
  pairs.add(pairKey(repaired.source, repaired.target));

  const splitEdges: StDagEdge[] = [
    { source: target.source, target: nodeId },
    { source: nodeId, target: target.target },
  ];
  for (const edge of splitEdges) {
    if (edge.source === edge.target) {
      return failure("self-loop", "移动节点会产生自环");
    }
    const pair = pairKey(edge.source, edge.target);
    if (pairs.has(pair)) {
      return failure("duplicate-edge", `移动节点会产生重复边 "${pair}"`);
    }
    pairs.add(pair);
  }

  return { ok: true, nodes, edges: [...base, repaired, ...splitEdges] };
}

/** 将节点移动到目标节点后方，拆开目标节点全部出边。 */
export function moveNodeAfterNode(
  nodes: StDagNode[],
  edges: StDagEdge[],
  nodeId: string,
  targetNodeId: string,
): StDagEditOutcome {
  const node = nodes.find((item) => item.id === nodeId);
  if (!node) return failure("node-not-found", `找不到节点 "${nodeId}"`);
  if (nodeId === targetNodeId) {
    return failure("incident-edge", `不能将节点 "${nodeId}" 移动到自身位置`);
  }
  if (!nodes.some((item) => item.id === targetNodeId)) {
    return failure("node-not-found", `找不到目标节点 "${targetNodeId}"`);
  }
  const detached = deleteNodes(nodes, edges, [nodeId]);
  if (!detached.ok) return detached;
  return insertNodeAfterNode(detached.nodes, detached.edges, targetNodeId, node);
}

/** 将节点移动到目标节点前方，拆开目标节点全部入边。 */
export function moveNodeBeforeNode(
  nodes: StDagNode[],
  edges: StDagEdge[],
  nodeId: string,
  targetNodeId: string,
): StDagEditOutcome {
  const node = nodes.find((item) => item.id === nodeId);
  if (!node) return failure("node-not-found", `找不到节点 "${nodeId}"`);
  if (nodeId === targetNodeId) {
    return failure("incident-edge", `不能将节点 "${nodeId}" 移动到自身位置`);
  }
  if (!nodes.some((item) => item.id === targetNodeId)) {
    return failure("node-not-found", `找不到目标节点 "${targetNodeId}"`);
  }
  const detached = deleteNodes(nodes, edges, [nodeId]);
  if (!detached.ok) return detached;
  return insertNodeBeforeNode(detached.nodes, detached.edges, targetNodeId, node);
}
