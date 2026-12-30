import type { PositionedNode } from "../types/canvas.ts";
import type { Dimensions } from "../types/layout.ts";
import type { Node } from "../types/st.ts";

function isFiniteDimension(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0;
}

function readDimensions(width: unknown, height: unknown): Dimensions | undefined {
  if (!isFiniteDimension(width) || !isFiniteDimension(height)) return undefined;
  return { width, height };
}

// 参考 xyflow：尺寸是否“已知”看定义而非 > 0；0 是合法尺寸，但 DOM 测量仍只采纳正数。
export function configuredDimensions(node: Node): Dimensions | undefined {
  return (
    readDimensions(node.measured?.width, node.measured?.height) ??
    readDimensions(node.width, node.height) ??
    readDimensions(node.initialWidth, node.initialHeight)
  );
}

export function sameDimensions(
  first: ReadonlyMap<string, Dimensions>,
  second: ReadonlyMap<string, Dimensions>,
): boolean {
  if (first.size !== second.size) return false;
  for (const [id, size] of first) {
    const other = second.get(id);
    if (!other || other.width !== size.width || other.height !== size.height) return false;
  }
  return true;
}

export function resolveDimensions(
  nodes: Node[],
  measured: ReadonlyMap<string, Dimensions>,
): Map<string, Dimensions> {
  const next = new Map<string, Dimensions>();
  for (const node of nodes) {
    const size = measured.get(node.id) ?? configuredDimensions(node);
    if (size) next.set(node.id, size);
  }
  return next;
}

export interface NodesBounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

function resolvedSize(node: Pick<PositionedNode, "width" | "height" | "measured">) {
  const width = node.measured?.width ?? node.width;
  const height = node.measured?.height ?? node.height;
  if (typeof width !== "number" || typeof height !== "number") return null;
  // 与 configuredDimensions 一致：尺寸是否已知看定义而非正数，0×0（如隐藏 junction）合法
  if (!Number.isFinite(width) || !Number.isFinite(height) || width < 0 || height < 0) return null;
  return { width, height };
}

/** 计算一组已定位节点的包围盒；尺寸取 measured 优先，其次节点配置的 width/height；0×0 按点参与计算，尺寸缺失或非法返回 null */
export function getNodesBounds(
  nodes: readonly Pick<PositionedNode, "position" | "width" | "height" | "measured">[],
): NodesBounds | null {
  if (nodes.length === 0) return null;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const node of nodes) {
    const size = resolvedSize(node);
    if (!size) return null;
    minX = Math.min(minX, node.position.x);
    minY = Math.min(minY, node.position.y);
    maxX = Math.max(maxX, node.position.x + size.width);
    maxY = Math.max(maxY, node.position.y + size.height);
  }
  return { x: minX, y: minY, width: maxX - minX, height: maxY - minY };
}
