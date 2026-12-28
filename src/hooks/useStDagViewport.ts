import { useCallback, useEffect, useRef } from "react";
import type { Dispatch } from "react";
import useLatestRef from "./useLatestRef.ts";
import type { FitViewOptions, LayoutSnapshot, Padding } from "../types/canvas.ts";
import type { Viewport } from "../types/general.ts";
import type { Dimensions, LayoutResult } from "../types/layout.ts";
import type { Direction } from "../types/st.ts";
import type { StDagAction, StDagState } from "../store/types.ts";
import { configuredDimensions } from "../utils/nodes.ts";

const DEFAULT_FIT_PADDING = 32;
const CENTER_ZOOM_STEP = 1.2;
const ZOOM_PRECISION = 1e4;

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

// 离散缩放收敛到 4 位小数，避免浮点尾数进入视口状态；滚轮连续缩放保留原始精度
function roundZoom(zoom: number): number {
  return Math.round(zoom * ZOOM_PRECISION) / ZOOM_PRECISION;
}

function resolvePaddingValue(
  field: keyof Padding,
  defaults: Padding | undefined,
  options: Padding | undefined,
): number {
  const value = options?.[field] ?? defaults?.[field];
  return typeof value === "number" && Number.isFinite(value)
    ? Math.max(0, value)
    : DEFAULT_FIT_PADDING;
}

function normalizePadding(padding: Padding | number | undefined): Padding | undefined {
  if (typeof padding !== "number") return padding;
  return { source: padding, target: padding, start: padding, end: padding };
}

/** 把流向语义的四向留白映射为屏幕物理边距；start/end 不随 direction 翻转 */
function resolveFitViewPadding(
  direction: Direction,
  defaults: Padding | number | undefined,
  options: Padding | number | undefined,
) {
  const defaultPadding = normalizePadding(defaults);
  const optionPadding = normalizePadding(options);
  const source = resolvePaddingValue("source", defaultPadding, optionPadding);
  const target = resolvePaddingValue("target", defaultPadding, optionPadding);
  const start = resolvePaddingValue("start", defaultPadding, optionPadding);
  const end = resolvePaddingValue("end", defaultPadding, optionPadding);
  switch (direction) {
    case "LR":
      return { top: start, right: target, bottom: end, left: source };
    case "RL":
      return { top: start, right: source, bottom: end, left: target };
    case "TB":
      return { top: source, right: end, bottom: target, left: start };
    case "BT":
      return { top: target, right: end, bottom: source, left: start };
  }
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

  const fitViewInternal = useCallback(
    (options: FitViewOptions = {}): boolean => {
      const snapshot = getLayoutSnapshot();
      if (!snapshot) return false;

      const canvasWidth = canvasSize.width;
      const canvasHeight = canvasSize.height;
      if (canvasWidth <= 0 || canvasHeight <= 0) return false;

      let minX = Infinity;
      let minY = Infinity;
      let maxX = -Infinity;
      let maxY = -Infinity;
      for (const node of snapshot.graph.nodes) {
        const position = snapshot.positions.get(node.id);
        if (!position) continue;
        const size = snapshot.dimensions.get(node.id) ?? configuredDimensions(node);
        if (!size) return false;
        minX = Math.min(minX, position.x);
        minY = Math.min(minY, position.y);
        maxX = Math.max(maxX, position.x + size.width);
        maxY = Math.max(maxY, position.y + size.height);
      }
      if (!Number.isFinite(minX) || !Number.isFinite(minY)) return false;

      const padding = resolveFitViewPadding(
        data.direction,
        fitViewDefaultsRef.current?.padding,
        options.padding,
      );
      const innerWidth = Math.max(0, canvasWidth - padding.left - padding.right);
      const innerHeight = Math.max(0, canvasHeight - padding.top - padding.bottom);
      const contentWidth = Math.max(1, maxX - minX);
      const contentHeight = Math.max(1, maxY - minY);
      const zoom = clamp(
        roundZoom(
          Math.min(
            Math.max(1, innerWidth) / contentWidth,
            Math.max(1, innerHeight) / contentHeight,
          ),
        ),
        data.minZoom,
        data.maxZoom,
      );
      setViewport({
        zoom,
        x: padding.left + (innerWidth - contentWidth * zoom) / 2 - minX * zoom,
        y: padding.top + (innerHeight - contentHeight * zoom) / 2 - minY * zoom,
      });
      return true;
    },
    [
      canvasSize.height,
      canvasSize.width,
      data.direction,
      data.maxZoom,
      data.minZoom,
      fitViewDefaultsRef,
      getLayoutSnapshot,
      setViewport,
    ],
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
  useEffect(() => {
    if (!data.fitView || didInitialFitRef.current || !certifiedLayout) return;
    if (!fitViewInternal()) return;
    didInitialFitRef.current = true;
  }, [certifiedLayout, data.fitView, fitViewInternal]);

  return {
    setViewport,
    getViewport,
    fitView,
    zoomIn,
    zoomOut,
  };
}
