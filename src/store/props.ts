import type { StDagProps } from "../types/canvas.ts";
import type { CrossAlign, MainAlign } from "../types/layout.ts";
import type { Direction, Edge, Graph, Node } from "../types/st.ts";
import { DEFAULT_AUTO_PAN_SPEED } from "../utils/auto-pan.ts";
import { normalizeFitViewOptions } from "../utils/fit-view.ts";
import { stDagLayoutEngine } from "../utils/layout/default.ts";
import { createPlanarityChecker } from "../utils/planarity.ts";
import type { StDagData } from "./types.ts";

export const DEFAULT_RANK_GAP = 120;
export const DEFAULT_NODE_GAP = 16;
export const DEFAULT_MIN_ZOOM = 0.5;
export const DEFAULT_MAX_ZOOM = 2;
export const DEFAULT_DIRECTION: Direction = "LR";
export const DEFAULT_CROSS_ALIGN: CrossAlign = "center";
export const DEFAULT_MAIN_ALIGN: MainAlign = "source";

const defaultPlanarityChecker = createPlanarityChecker();

export type StDagResolvedConfig = Pick<
  StDagData,
  | "minZoom"
  | "maxZoom"
  | "nodeTypes"
  | "edgeStates"
  | "direction"
  | "rankGap"
  | "nodeGap"
  | "crossAlign"
  | "mainAlign"
  | "layoutEngine"
  | "planarity"
  | "width"
  | "height"
  | "fitView"
  | "deletable"
  | "onBeforeDelete"
  | "onDelete"
  | "movable"
  | "moveSource"
  | "sitesOptions"
  | "nodeGhost"
  | "autoPanOnNodeMove"
  | "autoPanSpeed"
  | "onLayoutStatus"
  | "onSelectionChange"
  | "onGraphChange"
  | "onMove"
>;

export const ST_DAG_CONFIG_KEYS: ReadonlyArray<keyof StDagResolvedConfig> = [
  "minZoom",
  "maxZoom",
  "nodeTypes",
  "edgeStates",
  "direction",
  "rankGap",
  "nodeGap",
  "crossAlign",
  "mainAlign",
  "layoutEngine",
  "planarity",
  "width",
  "height",
  "fitView",
  "deletable",
  "onBeforeDelete",
  "onDelete",
  "movable",
  "moveSource",
  "sitesOptions",
  "nodeGhost",
  "autoPanOnNodeMove",
  "autoPanSpeed",
  "onLayoutStatus",
  "onSelectionChange",
  "onGraphChange",
  "onMove",
];

/** 将 StDag props 归一化为内部配置字段；Provider 初始化与 StoreUpdater 更新共用 */
export function resolveStDagConfig(props: StDagProps): StDagResolvedConfig {
  return {
    minZoom: props.minZoom ?? DEFAULT_MIN_ZOOM,
    maxZoom: props.maxZoom ?? DEFAULT_MAX_ZOOM,
    nodeTypes: props.nodeTypes,
    edgeStates: props.edgeStates,
    direction: props.direction ?? DEFAULT_DIRECTION,
    rankGap: props.rankGap ?? DEFAULT_RANK_GAP,
    nodeGap: props.nodeGap ?? DEFAULT_NODE_GAP,
    crossAlign: props.crossAlign ?? DEFAULT_CROSS_ALIGN,
    mainAlign: props.mainAlign ?? DEFAULT_MAIN_ALIGN,
    layoutEngine: props.layoutEngine ?? stDagLayoutEngine,
    planarity: props.planarity ?? defaultPlanarityChecker,
    width: props.width,
    height: props.height,
    fitView:
      props.fitView && typeof props.fitView === "object"
        ? normalizeFitViewOptions(props.fitView)
        : (props.fitView ?? false),
    deletable: props.deletable ?? false,
    onBeforeDelete: props.onBeforeDelete,
    onDelete: props.onDelete,
    movable: props.movable ?? false,
    moveSource: props.moveSource ?? "node",
    sitesOptions: props.sites,
    nodeGhost: props.nodeGhost,
    autoPanOnNodeMove: props.autoPanOnNodeMove ?? true,
    autoPanSpeed: props.autoPanSpeed ?? DEFAULT_AUTO_PAN_SPEED,
    onLayoutStatus: props.onLayoutStatus,
    onSelectionChange: props.onSelectionChange,
    onGraphChange: props.onGraphChange,
    onMove: props.onMove,
  };
}

export interface ResolvedInitialGraph {
  graph: Graph;
  nodesControlled: boolean;
  edgesControlled: boolean;
}

/** 受控判定与初始图分辨率：与 useStDagCanvas 既有语义一致 */
export function resolveInitialGraph(
  props: Pick<StDagProps, "nodes" | "edges" | "defaultNodes" | "defaultEdges">,
): ResolvedInitialGraph {
  const nodesControlled = props.nodes !== undefined;
  const edgesControlled = props.edges !== undefined;
  const controlled = nodesControlled || edgesControlled;
  const nodes: Node[] = controlled ? (props.nodes ?? []) : (props.defaultNodes ?? []);
  const edges: Edge[] = controlled ? (props.edges ?? []) : (props.defaultEdges ?? []);
  return { graph: { nodes, edges }, nodesControlled, edgesControlled };
}
