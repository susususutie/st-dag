import type { DragEvent } from "react";
import { useCallback } from "react";
import { ST_DAG_NODE_DRAG_MIME } from "../utils/node-drag.ts";

export interface UseNodeDragSourceOptions {
  nodeId: string;
  disabled: boolean;
  /** self 使用拖拽源自身作为预览；node 使用最近的节点盒作为预览 */
  dragImage?: "self" | "node";
}

/** 节点拖拽源内部 hook：写入自定义 MIME，并按需把整个节点设为拖拽预览。 */
export default function useNodeDragSource({
  nodeId,
  disabled,
  dragImage = "self",
}: UseNodeDragSourceOptions) {
  const handleDragStart = useCallback(
    (event: DragEvent<HTMLElement>) => {
      if (disabled) {
        event.preventDefault();
        return;
      }
      const dataTransfer = event.dataTransfer;
      if (!dataTransfer) return;
      dataTransfer.effectAllowed = "move";
      dataTransfer.setData(ST_DAG_NODE_DRAG_MIME, nodeId);
      if (dragImage !== "node" || typeof dataTransfer.setDragImage !== "function") return;

      const nodeElement = event.currentTarget.closest<HTMLElement>("[data-st-dag-node]");
      if (!nodeElement) return;
      const rect = nodeElement.getBoundingClientRect();
      const offsetX = rect.width > 0 ? event.clientX - rect.left : 0;
      const offsetY = rect.height > 0 ? event.clientY - rect.top : 0;
      dataTransfer.setDragImage(nodeElement, offsetX, offsetY);
    },
    [disabled, dragImage, nodeId],
  );

  return { draggable: !disabled, onDragStart: handleDragStart };
}
