import type { Dispatch, ReactNode } from "react";
import ConfigContext from "../../contexts/ConfigContext.ts";
import DataContext from "../../contexts/DataContext.ts";
import DispatchContext from "../../contexts/DispatchContext.ts";
import ReactiveContext from "../../contexts/ReactiveContext.ts";
import { createInitialReactive } from "../../store/initialState.ts";
import type {
  StDagAction,
  StDagCapabilitiesContextValue,
  StDagContextValue,
  StDagDataContextValue,
  StDagReactive,
} from "../../store/types.ts";
import type { StDagHandle } from "../../types/canvas.ts";
import { stDagLayoutEngine } from "../../utils/layout/default.ts";

const alwaysPlanar = { test: () => ({ planar: true }) };

const fakeHandle = {
  deleteNodes: async () => ({ ok: true, graph: { nodes: [], edges: [] } }),
} as unknown as StDagHandle;

const fakeDispatch = (() => {}) as Dispatch<StDagAction>;

export function makeContextValue(overrides: Partial<StDagContextValue> = {}): StDagContextValue {
  return {
    uid: "st-test",
    viewport: { x: 0, y: 0, zoom: 1 },
    canvasSize: { width: 800, height: 400 },
    minZoom: 0.2,
    maxZoom: 2,
    fitViewOptions: {},
    selectedNodeId: null,
    direction: "LR",
    setViewport: () => {},
    fitView: () => {},
    zoomIn: () => {},
    zoomOut: () => {},
    getViewport: () => ({ x: 0, y: 0, zoom: 1 }),
    getGraph: () => ({ nodes: [], edges: [] }),
    getLayoutSnapshot: () => null,
    sites: [],
    startNodeMove: () => {},
    ...overrides,
  };
}

export function makeDataValue(
  value: StDagContextValue,
  overrides: Partial<StDagDataContextValue> = {},
): StDagDataContextValue {
  const { selectedNodeId, sites, viewport: _viewport, ...capabilities } = value;
  const graph = capabilities.getGraph();
  return {
    minZoom: capabilities.minZoom,
    maxZoom: capabilities.maxZoom,
    nodeTypes: undefined,
    edgeStates: undefined,
    direction: capabilities.direction,
    rankGap: 120,
    nodeGap: 16,
    crossAlign: "center",
    mainAlign: "source",
    layoutEngine: stDagLayoutEngine,
    planarity: alwaysPlanar,
    width: undefined,
    height: undefined,
    fitView: false,
    deletable: false,
    movable: false,
    moveSource: "node",
    dropSites: undefined,
    nodeGhost: undefined,
    autoPanOnNodeMove: true,
    autoPanSpeed: 900,
    onLayoutStatus: undefined,
    onSelectionChange: undefined,
    onGraphChange: undefined,
    onMove: undefined,
    graph,
    nodesControlled: false,
    edgesControlled: false,
    dimensions: new Map(),
    containerSize: { width: 800, height: 400 },
    layout: null,
    layoutError: null,
    selectedNodeId,
    seeded: true,
    validation: { ok: true, violations: [] },
    certifiedLayout: null,
    canvasSize: capabilities.canvasSize,
    nodeStructures: new Map(),
    resolvedDropSites: null,
    sites,
    nodesInitialized: false,
    layoutStatus: null,
    positionedNodes: [],
    capabilities: capabilities as StDagCapabilitiesContextValue,
    handle: fakeHandle,
    clearSelection: () => {},
    handleSelectNode: () => {},
    handleMeasure: () => {},
    ...overrides,
  };
}

export function withContext(
  value: StDagContextValue,
  children: ReactNode,
  reactiveOverrides: Partial<StDagReactive> = {},
  dataOverrides: Partial<StDagDataContextValue> = {},
) {
  const dataValue = makeDataValue(value, dataOverrides);
  const reactiveValue: StDagReactive = {
    ...createInitialReactive(),
    viewport: value.viewport,
    ...reactiveOverrides,
  };
  return (
    <DispatchContext.Provider value={fakeDispatch}>
      <ConfigContext.Provider value={{ uid: value.uid, domNode: null }}>
        <DataContext.Provider value={dataValue}>
          <ReactiveContext.Provider value={reactiveValue}>{children}</ReactiveContext.Provider>
        </DataContext.Provider>
      </ConfigContext.Provider>
    </DispatchContext.Provider>
  );
}
