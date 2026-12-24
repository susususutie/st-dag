import { useRef, useState } from "react";
import { NodeDropTargets, StDag, type StDagGraph, type StDagInsertionSite } from "st-dag";
import { COMPLEX_GRAPH, defaultNode, DemoScene } from "./shared.tsx";

function cloneGraph(graph: StDagGraph): StDagGraph {
  return { nodes: graph.nodes.map((n) => ({ ...n })), edges: graph.edges.map((e) => ({ ...e })) };
}

function describeTarget(target: StDagInsertionSite): string {
  if (target.kind === "main") return `主轴落点 ${target.key}`;
  return `分支落点 ${target.key}`;
}

export default function EditingDemo() {
  const dropSequence = useRef(0);
  const [resetKey, setResetKey] = useState(0);
  const [graph, setGraph] = useState<StDagGraph>(() => cloneGraph(COMPLEX_GRAPH));
  const [dragging, setDragging] = useState(false);

  const createNode = (_target: StDagInsertionSite, dataTransfer: DataTransfer) => {
    const payload = dataTransfer.getData("text/plain");
    if (payload !== "new-node") return null;
    dropSequence.current += 1;
    return defaultNode(`drop-${dropSequence.current}`, 120, 40);
  };

  const reset = () => {
    dropSequence.current = 0;
    setGraph(cloneGraph(COMPLEX_GRAPH));
    setDragging(false);
    setResetKey((key) => key + 1);
  };

  return (
    <DemoScene
      actions={[
        <button
          key="new"
          type="button"
          draggable
          onDragStart={(event) => {
            event.dataTransfer.setData("text/plain", "new-node");
            event.dataTransfer.effectAllowed = "copy";
            setDragging(true);
          }}
          onDragEnd={() => setDragging(false)}
        >
          新节点
        </button>,
        <button key="reset" type="button" onClick={reset}>
          重置
        </button>,
      ]}
    >
      <StDag key={resetKey} nodes={graph.nodes} edges={graph.edges} fitView>
        <NodeDropTargets
          active={dragging}
          createNode={createNode}
          onEdit={({ target, nodeId, result }) => {
            setDragging(false);
            if (result.ok) setGraph(result.graph);
            console.log(describeTarget(target), nodeId, result.ok);
          }}
        />
      </StDag>
    </DemoScene>
  );
}
