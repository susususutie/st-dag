import type { StDagPositionedNode } from "../types/canvas.ts";

export interface NodesBounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

function resolvedSize(node: Pick<StDagPositionedNode, "width" | "height" | "measured">) {
  const width = node.measured?.width ?? node.width;
  const height = node.measured?.height ?? node.height;
  if (typeof width !== "number" || typeof height !== "number") return null;
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) return null;
  return { width, height };
}

/** 计算一组已定位节点的包围盒；尺寸取 measured 优先，其次节点配置的 width/height */
export function getNodesBounds(
  nodes: readonly Pick<StDagPositionedNode, "position" | "width" | "height" | "measured">[],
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
