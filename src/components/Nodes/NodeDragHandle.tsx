import type { ReactNode } from "react";
import useNodeDragHandle from "../../hooks/useNodeDragHandle.ts";

export interface NodeDragHandleProps {
  nodeId: string;
  /** 为 true 时不写入拖拽 payload，也不可拖拽 */
  disabled?: boolean;
  /** 悬停提示，默认“拖动节点” */
  title?: string;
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
  children,
}: NodeDragHandleProps) {
  const handle = useNodeDragHandle<HTMLSpanElement>({ nodeId, disabled });

  return (
    <span
      {...handle}
      className="st-dag__node-drag-handle"
      data-disabled={disabled ? "true" : "false"}
      title={title}
      aria-hidden="true"
      onPointerDown={(event) => event.stopPropagation()}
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
    </span>
  );
}
