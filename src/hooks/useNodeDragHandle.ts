import type { PointerEvent as ReactPointerEvent } from "react";
import { useCallback } from "react";
import { useStDagCapabilities } from "../contexts/StDagContext.tsx";
import type { NodeGhostRender } from "../types/canvas.ts";

export interface UseNodeDragHandleOptions {
  /** 被拖拽节点的 id */
  nodeId: string;
  /** 为 true 时不启动拖拽 */
  disabled?: boolean;
  /** 自定义节点幽灵；未提供时使用 StDag 的 nodeGhost 或默认圆形动画 */
  nodeGhost?: NodeGhostRender;
}

/** 可直接展开到任意元素上的拖拽抓手属性 */
export interface NodeDragHandleAttributes<T extends HTMLElement = HTMLElement> {
  onPointerDown: (event: ReactPointerEvent<T>) => void;
  "data-st-drag-handle": "";
}

/**
 * 节点拖拽抓手行为：只提供指针按下启动拖拽与交互保护标记，不约束渲染元素。
 * 拖拽幽灵由画布统一渲染，尺寸随画布缩放。
 */
export default function useNodeDragHandle<T extends HTMLElement = HTMLElement>({
  nodeId,
  disabled = false,
  nodeGhost,
}: UseNodeDragHandleOptions): NodeDragHandleAttributes<T> {
  const { startNodeMove } = useStDagCapabilities();
  const onPointerDown = useCallback(
    (event: ReactPointerEvent<T>) => {
      if (disabled || event.button !== 0) return;
      startNodeMove(nodeId, event, { nodeGhost });
    },
    [disabled, nodeGhost, nodeId, startNodeMove],
  );
  return {
    onPointerDown,
    "data-st-drag-handle": "",
  };
}
