import type { CSSProperties } from "react";
import useData from "../hooks/useData.ts";
import useReactive from "../hooks/useReactive.ts";
import type { NodeGhostRenderProps } from "../types/canvas.ts";

function validPositive(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value > 0;
}

/**
 * 节点幽灵：读取 Data 层 nodeGhost 配置与 Reactive 层幽灵字段，只负责渲染。
 * 自定义 render 直接返回其 DOM，不额外包裹节点；默认渲染单个 .st__node-ghost 元素。
 */
export default function NodeGhost() {
  const data = useData();
  const state = useReactive();
  const options = data.nodeGhost;

  if (options === false) return null;
  const isMoving = options?.isMoving ?? state.isMoving;
  if (!isMoving) return null;

  const configuredSize = validPositive(options?.size) ? options.size : undefined;
  const stateWidth = state.nodeGhostWidth > 0 ? state.nodeGhostWidth : undefined;
  const stateHeight = state.nodeGhostHeight > 0 ? state.nodeGhostHeight : undefined;
  const width = options?.nodeGhostWidth ?? stateWidth ?? configuredSize ?? 24;
  const height = options?.nodeGhostHeight ?? stateHeight ?? configuredSize ?? width;
  const size = configuredSize ?? stateWidth ?? width;
  const left = options?.nodeGhostX ?? state.nodeGhostX;
  const top = options?.nodeGhostY ?? state.nodeGhostY;
  const nodeGhostId = options?.nodeGhostId !== undefined ? options.nodeGhostId : state.nodeGhostId;
  const overTarget = state.nodeGhostActiveKey !== null;
  const node = nodeGhostId
    ? (data.capabilities.getGraph().nodes.find((item) => item.id === nodeGhostId) ?? null)
    : null;
  const render = state.nodeGhostRender ?? options?.render;

  if (render !== undefined && render !== null) {
    if (typeof render === "function") {
      const renderProps: NodeGhostRenderProps = {
        node,
        size,
        width,
        height,
        left,
        top,
        overTarget,
      };
      return <>{render(renderProps)}</>;
    }
    return <>{render}</>;
  }

  const originWidth = state.nodeGhostOriginWidth > 0 ? state.nodeGhostOriginWidth : width;
  const originHeight = state.nodeGhostOriginHeight > 0 ? state.nodeGhostOriginHeight : height;
  const style = {
    left: `${left}px`,
    top: `${top}px`,
    "--st-node-ghost-size": `${size}px`,
    "--st-node-ghost-width": `${width}px`,
    "--st-node-ghost-height": `${height}px`,
    "--st-node-ghost-origin-width": `${originWidth}px`,
    "--st-node-ghost-origin-height": `${originHeight}px`,
  } as CSSProperties;

  return (
    <div
      className="st__node-ghost"
      data-st-node-ghost=""
      data-node-id={nodeGhostId ?? undefined}
      data-over-target={overTarget ? "true" : "false"}
      style={style}
    />
  );
}
