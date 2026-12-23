import { NodeDragHandle, NodeDropTargets, StDag, type StDagNodeProps } from "st-dag";
import { BASIC_GRAPH, DemoScene } from "./shared.tsx";

function HandleNode({ id, data }: StDagNodeProps) {
  const label = typeof data.label === "string" ? data.label : id;
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
      <NodeDragHandle
        nodeId={id}
        preview={
          <div
            style={{
              padding: "6px 10px",
              borderRadius: 8,
              background: "#1d4ed8",
              color: "#fff",
              fontSize: 12,
            }}
          >
            移动
          </div>
        }
      >
        <span
          style={{
            padding: "2px 6px",
            borderRadius: 4,
            background: "#dbeafe",
            color: "#1d4ed8",
            fontSize: 12,
            cursor: "grab",
          }}
        >
          ⠿
        </span>
      </NodeDragHandle>
      <span>{label}</span>
    </div>
  );
}

const NODE_TYPES = { default: HandleNode, source: HandleNode, target: HandleNode };

/** NodeDragHandle：自定义 preview 与 children */
export default function DragMoveHandleDemo() {
  return (
    <DemoScene>
      <StDag
        defaultNodes={BASIC_GRAPH.nodes}
        defaultEdges={BASIC_GRAPH.edges}
        nodeTypes={NODE_TYPES}
        movable
        dragSource="handle"
        fitView
      >
        <NodeDropTargets />
      </StDag>
    </DemoScene>
  );
}
