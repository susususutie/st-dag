import type { DragEvent } from "react";
import useNodeDragSource from "./useNodeDragSource.ts";

export interface UseNodeDragHandleOptions {
  /** 被拖拽节点的 id，写入拖拽 payload */
  nodeId: string;
  /** 为 true 时不启动拖拽 */
  disabled?: boolean;
  /** 拖拽预览：默认 "node" 使用整个节点盒，"self" 使用当前元素 */
  dragImage?: "node" | "self";
}

/** 可直接展开到任意元素上的拖拽抓手属性 */
export interface NodeDragHandleAttributes<T extends HTMLElement = HTMLElement> {
  draggable: boolean;
  onDragStart: (event: DragEvent<T>) => void;
  "data-st-dag-drag-handle": "";
}

/**
 * 节点拖拽抓手行为：只提供拖拽事件与交互保护标记，不约束渲染元素。
 * 需要圆点、箭头或图片等自定义外观时，在自定义节点里展开到自己的元素上。
 */
export default function useNodeDragHandle<T extends HTMLElement = HTMLElement>({
  nodeId,
  disabled = false,
  dragImage = "node",
}: UseNodeDragHandleOptions): NodeDragHandleAttributes<T> {
  const source = useNodeDragSource({ nodeId, disabled, dragImage });
  return {
    draggable: source.draggable,
    onDragStart: source.onDragStart as NodeDragHandleAttributes<T>["onDragStart"],
    "data-st-dag-drag-handle": "",
  };
}
