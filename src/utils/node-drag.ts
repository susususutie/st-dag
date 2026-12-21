/** 节点拖拽 payload 的自定义 MIME，避免污染 text/plain 文本拖放 */
export const ST_DAG_NODE_DRAG_MIME = "application/x-st-dag-node";

/** 判断当前 DataTransfer 是否携带节点拖拽 payload；dragenter/dragover 阶段可用 */
export function isNodeDrag(dataTransfer: DataTransfer | null): boolean {
  if (!dataTransfer) return false;
  const types = dataTransfer.types;
  for (let index = 0; index < types.length; index += 1) {
    if (types[index] === ST_DAG_NODE_DRAG_MIME) return true;
  }
  return false;
}

/** 读取被拖拽的节点 id；drop 阶段或同源 dragstart 监听中可用 */
export function getNodeDragId(dataTransfer: DataTransfer | null): string | null {
  if (!dataTransfer) return null;
  const nodeId = dataTransfer.getData(ST_DAG_NODE_DRAG_MIME);
  return nodeId.length > 0 ? nodeId : null;
}
