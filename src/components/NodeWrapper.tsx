import { useEffect, useRef } from "react";
import type { ComponentType } from "react";
import useNodeDragSource from "../hooks/useNodeDragSource.ts";
import type { StDagEditResult, StDagNodeProps } from "../types/canvas.ts";
import type { XYPosition } from "../types/general.ts";
import type { StDagDimensions } from "../types/layout.ts";
import type { StDagNode, StDagNodeDragSource, StDagNodeStructure } from "../types/st-dag.ts";
import {
  isNodeDragBlockedTarget,
  isNodeSelectionBlockedTarget,
} from "../utils/node-interaction.ts";

export interface NodeWrapperProps {
  node: StDagNode;
  NodeComponent: ComponentType<StDagNodeProps>;
  position: XYPosition | undefined;
  selected: boolean;
  deletable: boolean;
  movable: boolean;
  structure: StDagNodeStructure;
  onSelect: (id: string) => void;
  onMeasure: (id: string, dimensions: StDagDimensions) => void;
  onDelete: (id: string) => Promise<StDagEditResult>;
}

/** 单个节点容器：定位、测量、点击选中与整节点拖拽源；不承担按钮语义。 */
function nodeTypeClass(type: string | undefined): string {
  const safe = (type ?? "default").replace(/[^a-zA-Z0-9_-]/g, "-") || "default";
  return `st-dag__node st-dag__node--${safe}`;
}

export default function NodeWrapper({
  node,
  NodeComponent,
  position,
  selected,
  deletable,
  movable,
  structure,
  onSelect,
  onMeasure,
  onDelete,
}: NodeWrapperProps) {
  const elementRef = useRef<HTMLDivElement>(null);
  const dragBlockedRef = useRef(false);
  const suppressClickRef = useRef(false);
  const interactive = node.interactive !== false;
  const isSelected = interactive && selected;
  const dragSource: StDagNodeDragSource = node.dragSource === "node" ? "node" : "handle";
  const wholeNodeDraggable = interactive && movable && dragSource === "node";
  const dragSourceProps = useNodeDragSource({
    nodeId: node.id,
    disabled: !wholeNodeDraggable,
  });

  useEffect(() => {
    const element = elementRef.current;
    if (!element || typeof ResizeObserver === "undefined") return;

    const observer = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      const borderBox = entry.borderBoxSize?.[0];
      onMeasure(node.id, {
        width: borderBox ? borderBox.inlineSize : entry.contentRect.width,
        height: borderBox ? borderBox.blockSize : entry.contentRect.height,
      });
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [node.id, onMeasure]);

  return (
    <div
      ref={elementRef}
      className={nodeTypeClass(node.type)}
      data-st-dag-node={node.id}
      data-id={node.id}
      data-node-id={node.id}
      data-selected={isSelected ? "true" : "false"}
      data-interactive={interactive ? "true" : "false"}
      data-draggable={wholeNodeDraggable ? "true" : "false"}
      aria-hidden={interactive ? undefined : true}
      draggable={dragSourceProps.draggable}
      style={{
        transform: `translate(${position?.x ?? 0}px, ${position?.y ?? 0}px)`,
        visibility: position ? "visible" : "hidden",
        width: node.width,
        height: node.height,
        pointerEvents: interactive ? undefined : "none",
      }}
      onPointerDownCapture={
        interactive
          ? (event) => {
              suppressClickRef.current = false;
              dragBlockedRef.current = isNodeDragBlockedTarget(event.target, event.currentTarget);
            }
          : undefined
      }
      onPointerDown={interactive ? (event) => event.stopPropagation() : undefined}
      onDragStart={
        interactive
          ? (event) => {
              suppressClickRef.current = true;
              // 抓手或其他嵌套拖拽源自己写入 payload，wrapper 不重复处理
              if (event.target !== event.currentTarget) return;
              if (!wholeNodeDraggable || dragBlockedRef.current) {
                event.preventDefault();
                event.stopPropagation();
                return;
              }
              dragSourceProps.onDragStart(event);
            }
          : undefined
      }
      onClick={
        interactive
          ? (event) => {
              event.stopPropagation();
              if (suppressClickRef.current) {
                suppressClickRef.current = false;
                return;
              }
              if (event.defaultPrevented) return;
              if (isNodeSelectionBlockedTarget(event.target, event.currentTarget)) return;
              onSelect(node.id);
            }
          : undefined
      }
    >
      <NodeComponent
        id={node.id}
        type={node.type}
        data={node.data ?? {}}
        selected={isSelected}
        deletable={deletable}
        movable={movable}
        dragSource={dragSource}
        structure={structure}
        deleteNode={() => onDelete(node.id)}
      />
    </div>
  );
}
