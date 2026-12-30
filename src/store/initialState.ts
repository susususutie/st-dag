import type { StDagProps } from "../types/canvas.ts";
import { resolveInitialGraph, resolveStDagConfig } from "./props.ts";
import type { StDagReactive, StDagState } from "./types.ts";

export function createInitialReactive(): StDagReactive {
  return {
    viewport: { x: 0, y: 0, zoom: 1 },
    initialFitDone: false,
    isPanning: false,
    isMoving: false,
    nodeGhostId: null,
    nodeGhostWidth: 0,
    nodeGhostHeight: 0,
    nodeGhostX: 0,
    nodeGhostY: 0,
    nodeGhostOriginWidth: 0,
    nodeGhostOriginHeight: 0,
    nodeGhostActiveKey: null,
    nodeGhostRender: undefined,
    hoveredNodeId: null,
    hoveredEdgeId: null,
  };
}

export const NODE_GHOST_RESET_REACTIVE: Partial<StDagReactive> = {
  isMoving: false,
  nodeGhostId: null,
  nodeGhostWidth: 0,
  nodeGhostHeight: 0,
  nodeGhostX: 0,
  nodeGhostY: 0,
  nodeGhostOriginWidth: 0,
  nodeGhostOriginHeight: 0,
  nodeGhostActiveKey: null,
  nodeGhostRender: undefined,
};

export interface InitStDagStateOptions {
  uid?: string;
  seeded?: boolean;
}

export function initStDagState(
  props: StDagProps,
  { uid = "", seeded = false }: InitStDagStateOptions = {},
): StDagState {
  const { graph, nodesControlled, edgesControlled } = resolveInitialGraph(props);
  const config = resolveStDagConfig(props);
  return {
    config: {
      uid: uid || props.id || "",
      domNode: null,
    },
    data: {
      ...config,
      graph,
      nodesControlled,
      edgesControlled,
      dimensions: new Map(),
      containerSize: { width: 0, height: 0 },
      layout: null,
      layoutError: null,
      selectedNodeId: null,
      seeded,
    },
    reactive: createInitialReactive(),
  };
}

export default function createInitialState(): StDagState {
  return initStDagState({});
}
