import type { CSSProperties } from "react";
import type { PanelPosition } from "../types/canvas.ts";

export const DEFAULT_PANEL_OFFSET = 16;

function toEdgeDistance(value: number | undefined): number {
  return typeof value === "number" && Number.isFinite(value)
    ? Math.max(0, value)
    : DEFAULT_PANEL_OFFSET;
}

/**
 * 面板停靠边距离：offsetX/offsetY 是相对对齐边的距离（px），非法值回退默认 16；
 * position="none" 由外部定位，不生成偏移样式。
 */
export function resolvePanelOffsetStyle(
  position: PanelPosition,
  offsetX: number = DEFAULT_PANEL_OFFSET,
  offsetY: number = DEFAULT_PANEL_OFFSET,
): CSSProperties | undefined {
  if (position === "none") return undefined;
  const x = `${toEdgeDistance(offsetX)}px`;
  const y = `${toEdgeDistance(offsetY)}px`;
  switch (position) {
    case "top-left":
      return { left: x, top: y };
    case "top-right":
      return { right: x, top: y };
    case "bottom-left":
      return { left: x, bottom: y };
    case "bottom-right":
      return { right: x, bottom: y };
  }
}
