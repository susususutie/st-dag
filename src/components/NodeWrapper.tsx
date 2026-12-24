import { useEffect, useRef } from "react";
import type { ComponentType } from "react";
import type {
  StDagEditResult,
  StDagNodeProps,
  StDagStartNodeMoveOptions,
} from "../types/canvas.ts";
import type { XYPosition } from "../types/general.ts";
import type { StDagDimensions } from "../types/layout.ts";
import type { StDagNode, StDagMoveSource, StDagNodeStructure } from "../types/st.ts";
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
  moveSource: StDagMoveSource;
  structure: StDagNodeStructure;
  onSelect: (id: string) => void;
  onMeasure: (id: string, dimensions: StDagDimensions) => void;
  onDelete: (id: string) => Promise<StDagEditResult>;
  /** 启动整节点指针拖拽；由画布注入 */
  onNodeMoveStart?: (
    nodeId: string,
    event: { clientX: number; clientY: number; pointerId: number; button: number },
    options?: StDagStartNodeMoveOptions,
  ) => void;
}

/** 单个节点容器：定位、测量、点击选中与整节点拖拽源；不承担按钮语义。 */
function nodeTypeClass(type: string | undefined): string {
  const safe = (type ?? "default").replace(/[^a-zA-Z0-9_-]/g, "-") || "default";
  return `st__node st__node--${safe}`;
}

export default function NodeWrapper({
  node,
  NodeComponent,
  position,
  selected,
  deletable,
  movable,
  moveSource,
  structure,
  onSelect,
  onMeasure,
  onDelete,
  onNodeMoveStart,
}: NodeWrapperProps) {
  const elementRef = useRef<HTMLDivElement>(null);
  const dragBlockedRef = useRef(false);
  const suppressClickRef = useRef(false);
  const interactive = node.interactive !== false;
  const isSelected = interactive && selected;
  const wholeNodeDraggable = interactive && movable && moveSource === "node";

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
      data-st-node={node.id}
      data-id={node.id}
      data-node-id={node.id}
      data-selected={isSelected ? "true" : "false"}
      data-interactive={interactive ? "true" : "false"}
      data-draggable={wholeNodeDraggable ? "true" : "false"}
      aria-hidden={interactive ? undefined : true}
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
              const target = event.target;
              suppressClickRef.current =
                typeof target === "object" &&
                target !== null &&
                "closest" in target &&
                (target as Element).closest("[data-st-drag-handle]") !== null;
              dragBlockedRef.current = isNodeDragBlockedTarget(target, event.currentTarget);
            }
          : undefined
      }
      onPointerDown={
        interactive
          ? (event) => {
              event.stopPropagation();
              if (!wholeNodeDraggable || event.button !== 0 || dragBlockedRef.current) return;
              onNodeMoveStart?.(node.id, event, {
                onActivate: () => {
                  suppressClickRef.current = true;
                },
              });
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
        moveSource={moveSource}
        structure={structure}
        deleteNode={() => onDelete(node.id)}
      />
    </div>
  );
}
