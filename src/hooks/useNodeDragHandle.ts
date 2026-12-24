import type { PointerEvent as ReactPointerEvent } from "react";
import { useCallback } from "react";
import { useStDagContext } from "../contexts/StDagContext.tsx";
import type { StDagMovePreview } from "../types/canvas.ts";

export interface UseNodeDragHandleOptions {
  /** 被拖拽节点的 id */
  nodeId: string;
  /** 为 true 时不启动拖拽 */
  disabled?: boolean;
  /** 自定义拖拽预览；未提供时使用 StDag 的 movePreview 或默认圆形动画 */
  preview?: StDagMovePreview;
}

/** 可直接展开到任意元素上的拖拽抓手属性 */
export interface NodeDragHandleAttributes<T extends HTMLElement = HTMLElement> {
  onPointerDown: (event: ReactPointerEvent<T>) => void;
  "data-st-drag-handle": "";
}

/**
 * 节点拖拽抓手行为：只提供指针按下启动拖拽与交互保护标记，不约束渲染元素。
 * 拖拽预览由画布统一渲染，尺寸随画布缩放。
 */
export default function useNodeDragHandle<T extends HTMLElement = HTMLElement>({
  nodeId,
  disabled = false,
  preview,
}: UseNodeDragHandleOptions): NodeDragHandleAttributes<T> {
  const { startNodeMove } = useStDagContext();
  const onPointerDown = useCallback(
    (event: ReactPointerEvent<T>) => {
      if (disabled || event.button !== 0) return;
      startNodeMove(nodeId, event, { preview });
    },
    [disabled, nodeId, preview, startNodeMove],
  );
  return {
    onPointerDown,
    "data-st-drag-handle": "",
  };
}
