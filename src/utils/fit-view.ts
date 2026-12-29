import type { FitViewOptions, LayoutSnapshot, Padding } from "../types/canvas.ts";
import type { Viewport } from "../types/general.ts";
import type { Dimensions } from "../types/layout.ts";
import type { Direction } from "../types/st.ts";
import { configuredDimensions } from "./nodes.ts";

export const DEFAULT_FIT_PADDING = 32;

/** 无 fitView 对象配置时复用的稳定空选项，供 Controls 等读取全局默认值 */
export const EMPTY_FIT_VIEW_OPTIONS: FitViewOptions = Object.freeze({});

const ZOOM_PRECISION = 1e4;
const PADDING_KEYS = ["source", "target", "start", "end"] as const;

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function roundZoom(zoom: number): number {
  return Math.round(zoom * ZOOM_PRECISION) / ZOOM_PRECISION;
}

function normalizeZoom(value: number | undefined): number | undefined {
  return typeof value === "number" && Number.isFinite(value) && value > 0 ? value : undefined;
}

function normalizePaddingValue(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) ? Math.max(0, value) : undefined;
}

function normalizePadding(padding: Padding | number | undefined): Padding | number | undefined {
  if (padding === undefined) return undefined;
  if (typeof padding === "number") return normalizePaddingValue(padding);
  if (padding === null || typeof padding !== "object") return undefined;

  const next: Padding = {};
  let changed = false;
  for (const key of PADDING_KEYS) {
    const raw = padding[key];
    if (raw === undefined) continue;
    const value = normalizePaddingValue(raw);
    if (value === undefined) {
      changed = true;
      continue;
    }
    next[key] = value;
    if (value !== raw) changed = true;
  }
  if (!changed) return padding;
  return Object.keys(next).length > 0 ? next : undefined;
}

/** 校验并归一化 fitView 选项：过滤非法数值，负 padding 钳到 0；无变化时保留原引用 */
export function normalizeFitViewOptions(options: FitViewOptions): FitViewOptions {
  const padding = normalizePadding(options.padding);
  const minZoom = normalizeZoom(options.minZoom);
  const maxZoom = normalizeZoom(options.maxZoom);
  if (padding === options.padding && minZoom === options.minZoom && maxZoom === options.maxZoom) {
    return options;
  }
  const next: FitViewOptions = {};
  if (padding !== undefined) next.padding = padding;
  if (minZoom !== undefined) next.minZoom = minZoom;
  if (maxZoom !== undefined) next.maxZoom = maxZoom;
  return next;
}

/** 把流向语义的四向留白映射为屏幕物理边距；start/end 不随 direction 翻转 */
export function resolveFitViewPadding(
  direction: Direction,
  defaults: Padding | number | undefined,
  options: Padding | number | undefined,
) {
  const normalize = (padding: Padding | number | undefined): Padding | undefined =>
    typeof padding === "number"
      ? { source: padding, target: padding, start: padding, end: padding }
      : padding;
  const defaultPadding = normalize(defaults);
  const optionPadding = normalize(options);
  const resolve = (field: keyof Padding): number => {
    const value = optionPadding?.[field] ?? defaultPadding?.[field];
    return typeof value === "number" && Number.isFinite(value)
      ? Math.max(0, value)
      : DEFAULT_FIT_PADDING;
  };
  const source = resolve("source");
  const target = resolve("target");
  const start = resolve("start");
  const end = resolve("end");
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

/**
 * 拟合缩放范围：fit 选项只能收紧全局视口范围，交集为空时回退全局范围。
 * maxZoom 偏小只会多留白、仍完整可见；minZoom 偏大则会放大到内容溢出，不能保证全览。
 */
export function resolveFitZoomRange(
  globalMinZoom: number,
  globalMaxZoom: number,
  options: Pick<FitViewOptions, "minZoom" | "maxZoom"> | undefined,
): { min: number; max: number } {
  const optionMin = normalizeZoom(options?.minZoom);
  const optionMax = normalizeZoom(options?.maxZoom);
  const min = Math.max(globalMinZoom, optionMin ?? globalMinZoom);
  const max = Math.min(globalMaxZoom, optionMax ?? globalMaxZoom);
  return min > max ? { min: globalMinZoom, max: globalMaxZoom } : { min, max };
}

export interface ContentBounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

/** 认证布局内容包围盒；任一带位置节点缺少尺寸时视为不可拟合 */
export function getContentBounds(snapshot: LayoutSnapshot): ContentBounds | null {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const node of snapshot.graph.nodes) {
    const position = snapshot.positions.get(node.id);
    if (!position) continue;
    const size = snapshot.dimensions.get(node.id) ?? configuredDimensions(node);
    if (!size) return null;
    minX = Math.min(minX, position.x);
    minY = Math.min(minY, position.y);
    maxX = Math.max(maxX, position.x + size.width);
    maxY = Math.max(maxY, position.y + size.height);
  }
  if (!Number.isFinite(minX) || !Number.isFinite(minY)) return null;
  return { minX, minY, maxX, maxY };
}

export interface ContentViewportInput {
  canvasSize: Dimensions;
  bounds: ContentBounds;
  direction: Direction;
  /** 全局 fitView 默认参数（已归一化） */
  defaults: FitViewOptions;
  /** 单次 fit 覆盖参数；1:1 等固定缩放不传 */
  options?: FitViewOptions;
  globalMinZoom: number;
  globalMaxZoom: number;
  /** "fit" 按内容自适应缩放；数字按固定目标缩放（仍受全局范围钳制） */
  zoom: "fit" | number;
}

/**
 * 把内容包围盒按 padding 放入画布；供 fitView、初始自动 fit 与 Controls 1:1 共用。
 * 未溢出时居中；主轴溢出时对齐 source 侧（LR 左边、RL 右边、TB 上边、BT 下边），交叉轴始终居中。
 */
export function computeContentViewport(input: ContentViewportInput): Viewport | null {
  const canvasWidth = input.canvasSize.width;
  const canvasHeight = input.canvasSize.height;
  if (canvasWidth <= 0 || canvasHeight <= 0) return null;

  const options = input.options ? normalizeFitViewOptions(input.options) : undefined;
  const padding = resolveFitViewPadding(input.direction, input.defaults.padding, options?.padding);
  const innerWidth = Math.max(0, canvasWidth - padding.left - padding.right);
  const innerHeight = Math.max(0, canvasHeight - padding.top - padding.bottom);
  const contentWidth = Math.max(1, input.bounds.maxX - input.bounds.minX);
  const contentHeight = Math.max(1, input.bounds.maxY - input.bounds.minY);

  let zoom: number;
  if (input.zoom === "fit") {
    const range = resolveFitZoomRange(input.globalMinZoom, input.globalMaxZoom, {
      minZoom: options?.minZoom ?? input.defaults.minZoom,
      maxZoom: options?.maxZoom ?? input.defaults.maxZoom,
    });
    const natural = Math.min(
      Math.max(1, innerWidth) / contentWidth,
      Math.max(1, innerHeight) / contentHeight,
    );
    zoom = clamp(roundZoom(natural), range.min, range.max);
  } else {
    zoom = clamp(input.zoom, input.globalMinZoom, input.globalMaxZoom);
  }

  const renderedWidth = contentWidth * zoom;
  const renderedHeight = contentHeight * zoom;
  let x = padding.left + (innerWidth - renderedWidth) / 2 - input.bounds.minX * zoom;
  let y = padding.top + (innerHeight - renderedHeight) / 2 - input.bounds.minY * zoom;

  const OVERFLOW_EPSILON = 1e-6;
  if (input.direction === "LR" || input.direction === "RL") {
    if (renderedWidth - innerWidth > OVERFLOW_EPSILON) {
      x =
        input.direction === "LR"
          ? padding.left - input.bounds.minX * zoom
          : canvasWidth - padding.right - input.bounds.maxX * zoom;
    }
  } else if (renderedHeight - innerHeight > OVERFLOW_EPSILON) {
    y =
      input.direction === "TB"
        ? padding.top - input.bounds.minY * zoom
        : canvasHeight - padding.bottom - input.bounds.maxY * zoom;
  }

  return { zoom, x, y };
}
