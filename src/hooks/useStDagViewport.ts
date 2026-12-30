import { useCallback, useLayoutEffect, useRef } from "react";
import type { Dispatch } from "react";
import useLatestRef from "./useLatestRef.ts";
import type { FitViewOptions, LayoutSnapshot } from "../types/canvas.ts";
import type { Viewport } from "../types/general.ts";
import type { Dimensions, LayoutResult } from "../types/layout.ts";
import type { StDagAction, StDagState } from "../store/types.ts";
import {
  computeContentViewport,
  EMPTY_FIT_VIEW_OPTIONS,
  getContentBounds,
} from "../utils/fit-view.ts";

const CENTER_ZOOM_STEP = 1.2;
const ZOOM_PRECISION = 1e4;

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

// 离散缩放收敛到 4 位小数，避免浮点尾数进入视口状态；滚轮连续缩放保留原始精度
function roundZoom(zoom: number): number {
  return Math.round(zoom * ZOOM_PRECISION) / ZOOM_PRECISION;
}

export interface UseStDagViewportOptions {
  state: StDagState;
  dispatch: Dispatch<StDagAction>;
  canvasSize: Dimensions;
  certifiedLayout: LayoutResult | null;
  getLayoutSnapshot: () => LayoutSnapshot | null;
}

/** 画布视口控制器：将视口写入 Reactive 层并提供 fitView/zoom 能力 */
export default function useStDagViewport({
  state,
  dispatch,
  canvasSize,
  certifiedLayout,
  getLayoutSnapshot,
}: UseStDagViewportOptions) {
  const data = state.data;
  const viewportRef = useRef<Viewport>(state.reactive.viewport);
  if (viewportRef.current !== state.reactive.viewport) {
    viewportRef.current = state.reactive.viewport;
  }
  const fitViewDefaultsRef = useLatestRef<FitViewOptions | undefined>(
    typeof data.fitView === "object" ? data.fitView : undefined,
  );

  const setViewport = useCallback(
    (update: Viewport | ((previous: Viewport) => Viewport)) => {
      const previous = viewportRef.current;
      const next = typeof update === "function" ? update(previous) : update;
      if (Object.is(next, previous)) return;
      viewportRef.current = next;
      dispatch({ type: "setReactive", payload: { viewport: next } });
    },
    [dispatch],
  );

  const computeFitViewport = useCallback(
    (options: FitViewOptions = {}): Viewport | null => {
      const snapshot = getLayoutSnapshot();
      if (!snapshot) return null;
      const bounds = getContentBounds(snapshot);
      if (!bounds) return null;

      return computeContentViewport({
        canvasSize,
        bounds,
        direction: data.direction,
        defaults: fitViewDefaultsRef.current ?? EMPTY_FIT_VIEW_OPTIONS,
        options,
        globalMinZoom: data.minZoom,
        globalMaxZoom: data.maxZoom,
        zoom: "fit",
      });
    },
    [canvasSize, data.direction, data.maxZoom, data.minZoom, fitViewDefaultsRef, getLayoutSnapshot],
  );

  const fitViewInternal = useCallback(
    (options: FitViewOptions = {}): boolean => {
      const nextViewport = computeFitViewport(options);
      if (!nextViewport) return false;
      setViewport(nextViewport);
      return true;
    },
    [computeFitViewport, setViewport],
  );

  const fitView = useCallback(
    (options?: FitViewOptions) => {
      fitViewInternal(options);
    },
    [fitViewInternal],
  );

  const zoomAtCenter = useCallback(
    (factor: number) => {
      const centerX = canvasSize.width / 2;
      const centerY = canvasSize.height / 2;
      setViewport((previous) => {
        const nextZoom = clamp(roundZoom(previous.zoom * factor), data.minZoom, data.maxZoom);
        if (nextZoom === previous.zoom) return previous;
        const scale = nextZoom / previous.zoom;
        return {
          zoom: nextZoom,
          x: centerX - (centerX - previous.x) * scale,
          y: centerY - (centerY - previous.y) * scale,
        };
      });
    },
    [canvasSize.height, canvasSize.width, data.maxZoom, data.minZoom, setViewport],
  );

  const zoomIn = useCallback(() => zoomAtCenter(CENTER_ZOOM_STEP), [zoomAtCenter]);
  const zoomOut = useCallback(() => zoomAtCenter(1 / CENTER_ZOOM_STEP), [zoomAtCenter]);
  const getViewport = useCallback(() => viewportRef.current, []);

  const didInitialFitRef = useRef(false);
  // 初始 fit 放在绘制前，与布局首帧同一次提交，避免先按默认视口画一帧再跳变
  useLayoutEffect(() => {
    if (!data.fitView || didInitialFitRef.current || !certifiedLayout) return;
    const nextViewport = computeFitViewport();
    if (!nextViewport) return;
    didInitialFitRef.current = true;
    viewportRef.current = nextViewport;
    dispatch({
      type: "setReactive",
      payload: { viewport: nextViewport, initialFitDone: true },
    });
  }, [certifiedLayout, computeFitViewport, data.fitView, dispatch]);

  return {
    setViewport,
    getViewport,
    fitView,
    zoomIn,
    zoomOut,
  };
}
