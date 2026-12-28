import type { ComponentType } from "react";
import NodeWrapper from "../components/NodeWrapper.tsx";
import DefaultNode from "../components/Nodes/DefaultNode.tsx";
import SourceNode from "../components/Nodes/SourceNode.tsx";
import TargetNode from "../components/Nodes/TargetNode.tsx";
import JunctionNode from "../components/Nodes/JunctionNode.tsx";
import useData from "../hooks/useData.ts";
import type { NodeProps } from "../types/canvas.ts";
import { createNodeStructureFallback } from "../utils/node-structure.ts";

const BUILT_IN_NODE_TYPES: Record<string, ComponentType<NodeProps>> = {
  default: DefaultNode,
  source: SourceNode,
  target: TargetNode,
  junction: JunctionNode,
};

/** 节点渲染器：读取 Data 层状态后交给 NodeWrapper 定位与测量 */
export default function NodeRenderer() {
  const data = useData();
  if (!data.validation.ok) return null;

  const positions = data.certifiedLayout?.positions;
  const { deletable, movable, nodeTypes, selectedNodeId, nodeStructures, moveSource } = data;
  const deletePolicy = typeof deletable === "function" ? deletable : undefined;
  const deletableEnabled = !!deletable;
  const movePolicy = typeof movable === "function" ? movable : undefined;
  const movableEnabled = !!movable;

  return (
    <div className="st__nodes">
      {data.graph.nodes.map((node) => {
        const nodeType = node.type ?? "default";
        const NodeComponent: ComponentType<NodeProps> =
          nodeTypes?.[nodeType] ?? BUILT_IN_NODE_TYPES[nodeType] ?? DefaultNode;
        const structure = nodeStructures.get(node.id) ?? createNodeStructureFallback(node);
        const nodeDeletable =
          deletableEnabled &&
          node.interactive !== false &&
          !structure.isSource &&
          !structure.isTarget &&
          (deletePolicy ? deletePolicy(node, structure) : true);
        const nodeMovable =
          movableEnabled &&
          node.interactive !== false &&
          node.type !== "junction" &&
          !structure.isSource &&
          !structure.isTarget &&
          (movePolicy ? movePolicy(node, structure) : true);
        return (
          <NodeWrapper
            key={node.id}
            node={node}
            NodeComponent={NodeComponent}
            position={positions?.get(node.id)}
            selected={selectedNodeId === node.id}
            deletable={nodeDeletable}
            movable={nodeMovable}
            moveSource={moveSource}
            structure={structure}
            onSelect={data.handleSelectNode}
            onMeasure={data.handleMeasure}
            onDelete={(nodeId) => data.handle.deleteNodes([nodeId])}
            onNodeMoveStart={data.capabilities.startNodeMove}
          />
        );
      })}
    </div>
  );
}
