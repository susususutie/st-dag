import type { ReactNode } from "react";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import useNodeDragHandle from "../../hooks/useNodeDragHandle.ts";

export interface NodeDragHandleProps {
  nodeId: string;
  /** 为 true 时不写入拖拽 payload，也不可拖拽 */
  disabled?: boolean;
  /** 悬停提示，默认“拖动节点” */
  title?: string;
  /**
   * 拖拽预览：默认 "node" 使用整个节点盒，"self" 使用当前抓手元素；
   * 传入其他 ReactNode 时渲染为离屏预览（不受画布缩放影响），并以光标为中心跟随。
   */
  preview?: ReactNode;
  /** 自定义抓手内容；缺省显示六点抓手图标 */
  children?: ReactNode;
}

/**
 * 内置节点抓手：默认视觉 + 拖拽行为。
 * 需要完全自定义外观时使用 useNodeDragHandle，把返回属性展开到自己的元素上。
 */
export default function NodeDragHandle({
  nodeId,
  disabled = false,
  title = "拖动节点",
  preview = "node",
  children,
}: NodeDragHandleProps) {
  const previewRef = useRef<HTMLSpanElement>(null);
  const [portalTarget, setPortalTarget] = useState<HTMLElement | null>(null);
  const customPreview = preview !== "node" && preview !== "self";
  const handle = useNodeDragHandle<HTMLSpanElement>({
    nodeId,
    disabled,
    dragImage: preview === "node" ? "node" : "self",
  });

  // 预览挂在 body 上，避免被画布的 transform/缩放影响快照尺寸
  useEffect(() => {
    if (customPreview) setPortalTarget(document.body);
  }, [customPreview]);

  return (
    <span
      {...handle}
      className="st__node-drag-handle"
      data-disabled={disabled ? "true" : "false"}
      title={title}
      aria-hidden="true"
      onPointerDown={(event) => event.stopPropagation()}
      onDragStart={(event) => {
        handle.onDragStart(event);
        const element = previewRef.current;
        if (!element) return;
        const rect = element.getBoundingClientRect();
        event.dataTransfer?.setDragImage(element, rect.width / 2, rect.height / 2);
      }}
    >
      {children ?? (
        <svg viewBox="0 0 10 14" aria-hidden="true" focusable="false">
          <g fill="currentColor">
            <circle cx="3" cy="3" r="1" />
            <circle cx="7" cy="3" r="1" />
            <circle cx="3" cy="7" r="1" />
            <circle cx="7" cy="7" r="1" />
            <circle cx="3" cy="11" r="1" />
            <circle cx="7" cy="11" r="1" />
          </g>
        </svg>
      )}
      {customPreview && portalTarget
        ? createPortal(
            <span ref={previewRef} className="st__node-drag-preview" aria-hidden="true">
              {preview}
            </span>,
            portalTarget,
          )
        : null}
    </span>
  );
}
