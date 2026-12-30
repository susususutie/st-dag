import { useMemo, useRef } from "react";
import type { Dispatch } from "react";
import useLatestRef from "./useLatestRef.ts";
import useNodeGhost from "./useNodeGhost.ts";
import useStDagCanvas from "./useStDagCanvas.ts";
import useStDagEditing from "./useStDagEditing.ts";
import useStDagViewport from "./useStDagViewport.ts";
import { EMPTY_FIT_VIEW_OPTIONS } from "../utils/fit-view.ts";
import type {
  StDagAction,
  StDagCapabilitiesContextValue,
  StDagDataContextValue,
  StDagState,
} from "../store/types.ts";

/** 画布运行时控制器：读写四层 store，派生出 Data 层 Context 值 */
export default function useStDagController(
  state: StDagState,
  dispatch: Dispatch<StDagAction>,
): StDagDataContextValue {
  const { data } = state;

  const canvas = useStDagCanvas({ state, dispatch });
  const viewport = useStDagViewport({
    state,
    dispatch,
    canvasSize: canvas.canvasSize,
    certifiedLayout: canvas.certifiedLayout,
    getLayoutSnapshot: canvas.getLayoutSnapshot,
  });

  const editing = useStDagEditing({
    graphRef: canvas.graphRef,
    layoutRef: canvas.layoutRef,
    dimensions: data.dimensions,
    selectedIdRef: canvas.selectedIdRef,
    engine: data.layoutEngine,
    checker: data.planarity,
    optionsKey: canvas.optionsKey,
    direction: data.direction,
    rankGap: data.rankGap,
    nodeGap: data.nodeGap,
    crossAlign: data.crossAlign,
    mainAlign: data.mainAlign,
    commitEdit: canvas.commitEdit,
    getPositionedNodes: canvas.getPositionedNodes,
    getGraph: canvas.getGraph,
    getLayoutSnapshot: canvas.getLayoutSnapshot,
    clearSelection: canvas.clearSelection,
    handleSelectNode: canvas.handleSelectNode,
    fitView: viewport.fitView,
    zoomIn: viewport.zoomIn,
    zoomOut: viewport.zoomOut,
    getViewport: viewport.getViewport,
    movable: data.movable,
    deletable: data.deletable,
    onBeforeDelete: data.onBeforeDelete,
    onDelete: data.onDelete,
    onGraphChange: data.onGraphChange,
    onLayoutStatus: data.onLayoutStatus,
  });

  const movableRef = useLatestRef(data.movable);
  const autoPanOnNodeMoveRef = useLatestRef(data.autoPanOnNodeMove);
  const autoPanSpeedRef = useLatestRef(data.autoPanSpeed);
  const onMoveRef = useLatestRef(data.onMove);
  const domNodeRef = useRef<HTMLDivElement | null>(null);
  domNodeRef.current = state.config.domNode;

  const startNodeMove = useNodeGhost(
    data.nodeGhost,
    {
      rootRef: domNodeRef,
      handleRef: editing.handleRef,
      graphRef: canvas.graphRef,
      movableRef,
      sitesRef: canvas.sitesRef,
      autoPanOnNodeMoveRef,
      autoPanSpeedRef,
      onMoveRef,
      getLayoutSnapshot: canvas.getLayoutSnapshot,
      getViewport: viewport.getViewport,
      setViewport: viewport.setViewport,
    },
    dispatch,
  );

  const capabilities = useMemo<StDagCapabilitiesContextValue>(
    () => ({
      uid: state.config.uid,
      canvasSize: canvas.canvasSize,
      minZoom: data.minZoom,
      maxZoom: data.maxZoom,
      fitViewOptions: typeof data.fitView === "object" ? data.fitView : EMPTY_FIT_VIEW_OPTIONS,
      direction: data.direction,
      setViewport: viewport.setViewport,
      fitView: viewport.fitView,
      zoomIn: viewport.zoomIn,
      zoomOut: viewport.zoomOut,
      getViewport: viewport.getViewport,
      getGraph: canvas.getGraph,
      getLayoutSnapshot: canvas.getLayoutSnapshot,
      startNodeMove,
    }),
    [
      canvas.canvasSize,
      canvas.getGraph,
      canvas.getLayoutSnapshot,
      data.direction,
      data.fitView,
      data.maxZoom,
      data.minZoom,
      startNodeMove,
      state.config.uid,
      viewport.fitView,
      viewport.getViewport,
      viewport.setViewport,
      viewport.zoomIn,
      viewport.zoomOut,
    ],
  );

  const positionedNodes = useMemo(
    () => canvas.getPositionedNodes(),
    // canvas.getPositionedNodes 从 ref 读取最新图/布局/选中/尺寸，这些依赖变化时重算
    [canvas.getPositionedNodes, data.dimensions, data.graph, data.layout, data.selectedNodeId],
  );

  const dataValue = useMemo<StDagDataContextValue>(
    () => ({
      ...data,
      validation: canvas.validation,
      certifiedLayout: canvas.certifiedLayout,
      canvasSize: canvas.canvasSize,
      nodeStructures: canvas.nodeStructures,
      resolvedSites: canvas.resolvedSites,
      sites: canvas.sites,
      nodesInitialized: canvas.nodesInitialized,
      layoutStatus: canvas.layoutStatus,
      positionedNodes,
      capabilities,
      handle: editing.handle,
      clearSelection: canvas.clearSelection,
      handleSelectNode: canvas.handleSelectNode,
      handleMeasure: canvas.handleMeasure,
    }),
    [
      canvas.certifiedLayout,
      canvas.clearSelection,
      canvas.canvasSize,
      canvas.handleMeasure,
      canvas.handleSelectNode,
      canvas.layoutStatus,
      canvas.nodeStructures,
      canvas.nodesInitialized,
      canvas.resolvedSites,
      canvas.sites,
      canvas.validation,
      capabilities,
      data,
      editing.handle,
      positionedNodes,
    ],
  );

  return dataValue;
}
