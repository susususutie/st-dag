import type { CSSProperties, ReactNode } from "react";
import { useStDagCapabilities, useStDagSelection } from "../contexts/StDagContext.tsx";
import useViewport from "../hooks/useViewport.ts";
import type { Direction } from "../types/st.ts";

/**
 * 节点工具栏相对节点的放置侧（流向语义，随 direction 切换保持含义不变）：
 * - source/target：主轴侧（source=上游，target=下游）
 * - start/end：交叉轴侧（start=交叉轴坐标最小侧：LR 时为上方，TB 时为左侧）
 * 视口角落定位（如 Controls/MiniMap 的 position）是另一类语义，仍使用物理方位。
 */
export type NodeToolbarPosition = "source" | "target" | "start" | "end";
export type NodeToolbarAlign = "start" | "center" | "end";

export interface NodeToolbarProps {
  /** 目标节点 id；不传时使用当前选中节点 */
  nodeId?: string;
  /** 是否可见；不传时在目标节点存在时显示 */
  isVisible?: boolean;
  /** 相对节点的放置侧（流向语义），默认 "start" */
  position?: NodeToolbarPosition;
  /** 沿节点边的对齐方式，默认 "center" */
  align?: NodeToolbarAlign;
  /** 与节点的间距（px），默认 10 */
  offset?: number;
  children?: ReactNode;
}

type PhysicalSide = "top" | "right" | "bottom" | "left";

function resolveSide(position: NodeToolbarPosition, direction: Direction): PhysicalSide {
  switch (position) {
    case "source":
      return direction === "LR"
        ? "left"
        : direction === "RL"
          ? "right"
          : direction === "TB"
            ? "top"
            : "bottom";
    case "target":
      return direction === "LR"
        ? "right"
        : direction === "RL"
          ? "left"
          : direction === "TB"
            ? "bottom"
            : "top";
    case "start":
      return direction === "LR" || direction === "RL" ? "top" : "left";
    case "end":
      return direction === "LR" || direction === "RL" ? "bottom" : "right";
  }
}

/** 节点工具栏：定位到目标节点附近，随视口平移/缩放；位置按流向语义解析 */
export default function NodeToolbar({
  nodeId,
  isVisible,
  position = "start",
  align = "center",
  offset = 10,
  children,
}: NodeToolbarProps) {
  const viewport = useViewport();
  const { getLayoutSnapshot, direction } = useStDagCapabilities();
  const { selectedNodeId } = useStDagSelection();
  const targetId = nodeId ?? selectedNodeId;
  const snapshot = getLayoutSnapshot();
  const nodePos = targetId ? snapshot?.positions.get(targetId) : undefined;
  const nodeDim = targetId ? snapshot?.dimensions.get(targetId) : undefined;

  const visible = isVisible ?? Boolean(targetId);
  if (!visible || !targetId || !nodePos || !nodeDim) return null;

  const zoom = viewport.zoom > 0 ? viewport.zoom : 1;
  const x = viewport.x + nodePos.x * zoom;
  const y = viewport.y + nodePos.y * zoom;
  const w = nodeDim.width * zoom;
  const h = nodeDim.height * zoom;
  const side = resolveSide(position, direction);
  const horizontalEdge = side === "top" || side === "bottom";
  // 沿主轴的对齐要跟随主轴方向（RL/BT 翻转）；沿交叉轴的对齐不翻转（start 恒为屏幕最小侧）
  const alongMainAxis = horizontalEdge
    ? direction === "LR" || direction === "RL"
    : direction === "TB" || direction === "BT";
  const mainReversed = direction === "RL" || direction === "BT";
  const startIsMin = !alongMainAxis || !mainReversed;

  let left = x + w / 2;
  let top = y - offset;
  let translateX = "-50%";
  let translateY = "-100%";

  if (side === "bottom") {
    top = y + h + offset;
    translateY = "0";
  } else if (side === "left") {
    left = x - offset;
    top = y + h / 2;
    translateX = "-100%";
    translateY = "-50%";
  } else if (side === "right") {
    left = x + w + offset;
    top = y + h / 2;
    translateX = "0";
    translateY = "-50%";
  }

  if (horizontalEdge) {
    const atStart = align === "start" ? startIsMin : align === "end" ? !startIsMin : null;
    if (atStart === true) {
      left = x;
      translateX = "0";
    } else if (atStart === false) {
      left = x + w;
      translateX = "-100%";
    }
  } else {
    const atStart = align === "start" ? startIsMin : align === "end" ? !startIsMin : null;
    if (atStart === true) {
      top = y;
      translateY = "0";
    } else if (atStart === false) {
      top = y + h;
      translateY = "-100%";
    }
  }

  const style: CSSProperties = {
    position: "absolute",
    left,
    top,
    transform: `translate(${translateX}, ${translateY})`,
    pointerEvents: "auto",
  };

  return (
    <div
      className="st__node-toolbar"
      data-testid="st-node-toolbar"
      data-node-id={targetId}
      data-position={position}
      data-align={align}
      style={style}
      onPointerDown={(event) => event.stopPropagation()}
      onClick={(event) => event.stopPropagation()}
    >
      {children}
    </div>
  );
}
