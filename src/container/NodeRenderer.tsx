import type { ComponentType } from "react";
import NodeWrapper from "../components/NodeWrapper.tsx";
import DefaultNode from "../components/Nodes/DefaultNode.tsx";
import SourceNode from "../components/Nodes/SourceNode.tsx";
import TargetNode from "../components/Nodes/TargetNode.tsx";
import JunctionNode from "../components/Nodes/JunctionNode.tsx";
import type { EditResult, NodeProps, NodeTypes, StartNodeMoveOptions } from "../types/canvas.ts";
import type { XYPosition } from "../types/general.ts";
import type { Dimensions } from "../types/layout.ts";
import type { Node, MoveSource, NodeStructure } from "../types/st.ts";
import { createNodeStructureFallback } from "../utils/node-structure.ts";

interface NodeRendererProps {
  nodes: Node[];
  positions: ReadonlyMap<string, XYPosition> | undefined;
  nodeTypes?: NodeTypes;
  selectedId: string | null;
  onSelect: (id: string) => void;
  onMeasure: (id: string, dimensions: Dimensions) => void;
  deletable: boolean | ((node: Node, structure: NodeStructure) => boolean);
  movable: boolean | ((node: Node, structure: NodeStructure) => boolean);
  moveSource: MoveSource;
  structures: ReadonlyMap<string, NodeStructure>;
  onDeleteNode: (id: string) => Promise<EditResult>;
  onNodeMoveStart?: (
    nodeId: string,
    event: { clientX: number; clientY: number; pointerId: number; button: number },
    options?: StartNodeMoveOptions,
  ) => void;
}

const BUILT_IN_NODE_TYPES: Record<string, ComponentType<NodeProps>> = {
  default: DefaultNode,
  source: SourceNode,
  target: TargetNode,
  junction: JunctionNode,
};

/** 节点渲染器：选择 nodeTypes 组件后交给 NodeWrapper 定位与测量。 */
export default function NodeRenderer({
  nodes,
  positions,
  nodeTypes,
  selectedId,
  onSelect,
  onMeasure,
  deletable,
  movable,
  moveSource,
  structures,
  onDeleteNode,
  onNodeMoveStart,
}: NodeRendererProps) {
  const deletePolicy = typeof deletable === "function" ? deletable : undefined;
  const deletableEnabled = !!deletable;
  const movePolicy = typeof movable === "function" ? movable : undefined;
  const movableEnabled = !!movable;
  return (
    <div className="st__nodes">
      {nodes.map((node) => {
        const nodeType = node.type ?? "default";
        const NodeComponent: ComponentType<NodeProps> =
          nodeTypes?.[nodeType] ?? BUILT_IN_NODE_TYPES[nodeType] ?? DefaultNode;
        const structure = structures.get(node.id) ?? createNodeStructureFallback(node);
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
            selected={selectedId === node.id}
            deletable={nodeDeletable}
            movable={nodeMovable}
            moveSource={moveSource}
            structure={structure}
            onSelect={onSelect}
            onMeasure={onMeasure}
            onDelete={onDeleteNode}
            onNodeMoveStart={onNodeMoveStart}
          />
        );
      })}
    </div>
  );
}
