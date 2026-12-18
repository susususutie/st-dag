import type { MouseEvent } from "react";

export interface NodeDeleteButtonProps {
  onDelete: () => Promise<unknown>;
}

/** 内置节点删除按钮：阻止冒泡，避免触发节点选中或画布平移。 */
export default function NodeDeleteButton({ onDelete }: NodeDeleteButtonProps) {
  const handleClick = (event: MouseEvent<HTMLButtonElement>) => {
    event.stopPropagation();
    void onDelete();
  };

  return (
    <button
      type="button"
      className="st-dag__node-delete"
      aria-label="删除节点"
      title="删除节点"
      onPointerDown={(event) => event.stopPropagation()}
      onClick={handleClick}
      onKeyDown={(event) => event.stopPropagation()}
    >
      <svg viewBox="0 0 16 16" aria-hidden="true" focusable="false">
        <path
          d="M4 4l8 8M12 4l-8 8"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
        />
      </svg>
    </button>
  );
}
