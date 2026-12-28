import { useCallback, useEffect, useMemo, useRef } from "react";
import type { Dispatch } from "react";
import type { LayoutSnapshot, PositionedNode, Site } from "../types/canvas.ts";
import type { Dimensions, LayoutResult, LayoutStatus } from "../types/layout.ts";
import type { Graph, NodeStructure, Validation } from "../types/st.ts";
import type { ActiveLayout, StDagAction, StDagState } from "../store/types.ts";
import { resolveDropSitesOptions } from "../utils/drop-targets.ts";
import { getInsertionSites } from "../utils/insertion-sites.ts";
import { collectNodeStructures } from "../utils/node-structure.ts";
import { resolveDimensions, sameDimensions } from "../utils/nodes.ts";
import { validateStDag } from "../utils/validate.ts";

export interface UseStDagCanvasOptions {
  state: StDagState;
  dispatch: Dispatch<StDagAction>;
}

function layoutOptionsKey(
  direction: string,
  rankGap: number,
  nodeGap: number,
  crossAlign: string,
  mainAlign: string,
): string {
  return `${direction}|${rankGap}|${nodeGap}|${crossAlign}|${mainAlign}`;
}

/** 画布图状态、尺寸测量、布局计算、点位与选择：从四层 store 读取并 dispatch 回写 */
export default function useStDagCanvas({ state, dispatch }: UseStDagCanvasOptions) {
  const data = state.data;
  const stateRef = useRef(state);
  stateRef.current = state;

  const graphRef = useRef(data.graph);
  graphRef.current = data.graph;
  const layoutRef = useRef<ActiveLayout | null>(data.layout);
  layoutRef.current = data.layout;
  const selectedIdRef = useRef(data.selectedNodeId);
  selectedIdRef.current = data.selectedNodeId;
  const dimensionsRef = useRef(data.dimensions);
  dimensionsRef.current = data.dimensions;

  const layoutRequestRef = useRef(0);

  const validation = useMemo<Validation>(
    () => validateStDag(data.graph, { planarity: data.planarity }),
    [data.planarity, data.graph],
  );

  const layoutDimensions = useMemo(
    () => resolveDimensions(data.graph.nodes, data.dimensions),
    [data.dimensions, data.graph.nodes],
  );
  const dimensionsReady =
    data.graph.nodes.length > 0 && layoutDimensions.size === data.graph.nodes.length;
  const optionsKey = layoutOptionsKey(
    data.direction,
    data.rankGap,
    data.nodeGap,
    data.crossAlign,
    data.mainAlign,
  );

  useEffect(() => {
    const element = stateRef.current.config.domNode;
    if (!element || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      const borderBox = entry.borderBoxSize?.[0];
      const next = {
        width: borderBox ? borderBox.inlineSize : entry.contentRect.width,
        height: borderBox ? borderBox.blockSize : entry.contentRect.height,
      };
      const previous = stateRef.current.data.containerSize;
      if (previous.width === next.width && previous.height === next.height) return;
      dispatch({ type: "setData", payload: { containerSize: next } });
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [dispatch, state.config.domNode]);

  useEffect(() => {
    const current = stateRef.current.data;
    if (!validation.ok || !dimensionsReady) {
      layoutRequestRef.current += 1;
      layoutRef.current = null;
      if (current.layout !== null || current.layoutError !== null) {
        dispatch({ type: "setData", payload: { layout: null, layoutError: null } });
      }
      return;
    }

    const existing = layoutRef.current;
    if (
      existing &&
      existing.graph === current.graph &&
      existing.engine === current.layoutEngine &&
      existing.optionsKey === optionsKey &&
      sameDimensions(existing.dimensions, layoutDimensions)
    ) {
      return;
    }

    const requestId = ++layoutRequestRef.current;
    if (current.layoutError !== null) {
      dispatch({ type: "setData", payload: { layoutError: null } });
    }
    let cancelled = false;
    const graph = current.graph;
    const engine = current.layoutEngine;
    const options = {
      direction: current.direction,
      rankGap: current.rankGap,
      nodeGap: current.nodeGap,
      crossAlign: current.crossAlign,
      mainAlign: current.mainAlign,
    };

    void (async () => {
      try {
        const result = await engine({
          nodes: graph.nodes,
          edges: graph.edges,
          dimensions: layoutDimensions,
          options,
          branchOrder: layoutRef.current?.result.branchOrder,
        });
        if (cancelled || requestId !== layoutRequestRef.current) return;

        stateRef.current.data.onLayoutStatus?.(result.status);
        if (result.status.certified) {
          const active: ActiveLayout = {
            graph,
            dimensions: layoutDimensions,
            optionsKey,
            engine,
            result,
          };
          layoutRef.current = active;
          dispatch({ type: "setData", payload: { layout: active, layoutError: null } });
        } else {
          layoutRef.current = null;
          dispatch({ type: "setData", payload: { layout: null, layoutError: result.status } });
        }
      } catch (error) {
        if (cancelled || requestId !== layoutRequestRef.current) return;
        const reason = error instanceof Error ? error.message : String(error);
        const status: LayoutStatus = {
          certified: false,
          reason: `布局引擎执行失败：${reason}`,
        };
        stateRef.current.data.onLayoutStatus?.(status);
        layoutRef.current = null;
        dispatch({ type: "setData", payload: { layout: null, layoutError: status } });
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [dispatch, dimensionsReady, layoutDimensions, optionsKey, validation, data.layoutEngine]);

  const certifiedLayout: LayoutResult | null =
    data.layout && data.layout.graph === data.graph && data.layout.result.status.certified
      ? data.layout.result
      : null;

  const canvasSize = useMemo(
    () => ({
      width: data.width ?? data.containerSize.width,
      height: data.height ?? data.containerSize.height,
    }),
    [data.containerSize.height, data.containerSize.width, data.height, data.width],
  );

  const nodeStructures = useMemo<ReadonlyMap<string, NodeStructure>>(
    () => collectNodeStructures(data.graph, data.layout?.result.branchOrder),
    [data.graph, data.layout],
  );

  const resolvedDropSites = useMemo(
    () => resolveDropSitesOptions(data.dropSites),
    [data.dropSites],
  );
  const resolvedDropSitesRef = useRef(resolvedDropSites);
  resolvedDropSitesRef.current = resolvedDropSites;

  const sites = useMemo<Site[]>(() => {
    if (!resolvedDropSites || !data.layout || data.layout.graph !== data.graph) return [];
    if (!data.layout.result.status.certified) return [];
    const snapshot: LayoutSnapshot = {
      graph: data.layout.graph,
      positions: data.layout.result.positions,
      dimensions: data.layout.dimensions,
      edgeRoutes: data.layout.result.routes,
    };
    const raw = getInsertionSites(snapshot, {
      size: resolvedDropSites.size,
      branchSlots: resolvedDropSites.branchSlots,
    });
    return raw.filter((site) => resolvedDropSites.matches(site, "move"));
  }, [data.graph, data.layout, resolvedDropSites]);
  const sitesRef = useRef<Site[]>(sites);
  sitesRef.current = sites;

  const handleMeasure = useCallback(
    (id: string, size: Dimensions) => {
      if (!Number.isFinite(size.width) || !Number.isFinite(size.height)) return;
      if (size.width <= 0 || size.height <= 0) return;
      const measured = { width: Math.round(size.width), height: Math.round(size.height) };
      const previous = dimensionsRef.current;
      const existing = previous.get(id);
      if (existing && existing.width === measured.width && existing.height === measured.height) {
        return;
      }
      const next = new Map(previous);
      next.set(id, measured);
      dimensionsRef.current = next;
      dispatch({ type: "setData", payload: { dimensions: next } });
    },
    [dispatch],
  );

  const handleSelectNode = useCallback(
    (id: string) => {
      if (selectedIdRef.current === id) return;
      selectedIdRef.current = id;
      dispatch({ type: "setData", payload: { selectedNodeId: id } });
      stateRef.current.data.onSelectionChange?.(id);
    },
    [dispatch],
  );

  const clearSelection = useCallback(() => {
    if (selectedIdRef.current === null) return;
    selectedIdRef.current = null;
    dispatch({ type: "setData", payload: { selectedNodeId: null } });
    stateRef.current.data.onSelectionChange?.(null);
  }, [dispatch]);

  const getPositionedNodes = useCallback((): PositionedNode[] => {
    const positions = layoutRef.current?.result.positions;
    const dimensions = dimensionsRef.current;
    const selected = selectedIdRef.current;
    return graphRef.current.nodes.map((node) => ({
      ...node,
      position: positions?.get(node.id) ?? { x: 0, y: 0 },
      selected: selected === node.id,
      measured: dimensions.get(node.id),
    }));
  }, []);

  const getGraph = useCallback((): Graph => graphRef.current, []);

  const getLayoutSnapshot = useCallback((): LayoutSnapshot | null => {
    const active = layoutRef.current;
    if (!active || active.graph !== graphRef.current || !active.result.status.certified) {
      return null;
    }
    return {
      graph: active.graph,
      positions: active.result.positions,
      dimensions: active.dimensions,
      edgeRoutes: active.result.routes,
    };
  }, []);

  const commitEdit = useCallback(
    (nextGraph: Graph, nextLayout: ActiveLayout): void => {
      graphRef.current = nextGraph;
      layoutRef.current = nextLayout;
      dispatch({
        type: "setData",
        payload: { graph: nextGraph, layout: nextLayout, layoutError: null },
      });
    },
    [dispatch],
  );

  const layoutStatus = data.layout?.result.status ?? data.layoutError;

  return {
    validation,
    certifiedLayout,
    canvasSize,
    nodeStructures,
    resolvedDropSites,
    resolvedDropSitesRef,
    sites,
    sitesRef,
    nodesInitialized: dimensionsReady,
    layoutStatus,
    optionsKey,
    graphRef,
    layoutRef,
    selectedIdRef,
    getPositionedNodes,
    getGraph,
    getLayoutSnapshot,
    handleMeasure,
    handleSelectNode,
    clearSelection,
    commitEdit,
  };
}
