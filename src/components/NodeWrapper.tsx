import { useEffect, useRef } from "react";
import type { ComponentType } from "react";
import type { StDagEditResult, StDagNodeProps } from "../types/canvas.ts";
import type { XYPosition } from "../types/general.ts";
import type { StDagDimensions } from "../types/layout.ts";
import type { StDagNode, StDagNodeStructure } from "../types/st-dag.ts";

export interface NodeWrapperProps {
  node: StDagNode;
  NodeComponent: ComponentType<StDagNodeProps>;
  position: XYPosition | undefined;
  selected: boolean;
  deletable: boolean;
  structure: StDagNodeStructure;
  onSelect: (id: string) => void;
  onMeasure: (id: string, dimensions: StDagDimensions) => void;
  onDelete: (id: string) => Promise<StDagEditResult>;
}

/** 单个节点容器：定位、测量、选择。 */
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
  structure,
  onSelect,
  onMeasure,
  onDelete,
}: NodeWrapperProps) {
  const elementRef = useRef<HTMLDivElement>(null);
  const interactive = node.interactive !== false;
  const isSelected = interactive && selected;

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
      role={interactive ? "button" : undefined}
      tabIndex={interactive ? 0 : undefined}
      aria-hidden={interactive ? undefined : true}
      style={{
        transform: `translate(${position?.x ?? 0}px, ${position?.y ?? 0}px)`,
        visibility: position ? "visible" : "hidden",
        width: node.width,
        height: node.height,
        pointerEvents: interactive ? undefined : "none",
      }}
      onPointerDown={interactive ? (event) => event.stopPropagation() : undefined}
      onClick={
        interactive
          ? (event) => {
              event.stopPropagation();
              onSelect(node.id);
            }
          : undefined
      }
      onKeyDown={
        interactive
          ? (event) => {
              if (event.key !== "Enter" && event.key !== " ") return;
              event.preventDefault();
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
        structure={structure}
        deleteNode={() => onDelete(node.id)}
      />
    </div>
  );
}
