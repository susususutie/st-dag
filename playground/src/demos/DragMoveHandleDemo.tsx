import { NodeDragHandle, StDag, type NodeProps } from "st-dag";
import { BASIC_GRAPH, DemoScene } from "./shared.tsx";

function HandleNode({ id, data }: NodeProps) {
  const label = typeof data.label === "string" ? data.label : id;
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
      <NodeDragHandle
        nodeId={id}
        nodeGhost={({ left, top }) => (
          <div
            style={{
              position: "absolute",
              left,
              top,
              transform: "translate(-50%, -50%)",
              pointerEvents: "none",
              padding: "6px 10px",
              borderRadius: 8,
              background: "#1d4ed8",
              color: "#fff",
              fontSize: 12,
            }}
          >
            移动
          </div>
        )}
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

const NODE_TYPES = { default: HandleNode };

/** NodeDragHandle：自定义节点幽灵与 children */
export default function DragMoveHandleDemo() {
  return (
    <DemoScene>
      <StDag
        defaultNodes={BASIC_GRAPH.nodes}
        defaultEdges={BASIC_GRAPH.edges}
        nodeTypes={NODE_TYPES}
        movable
        moveSource="handle"
        fitView
      />
    </DemoScene>
  );
}
