import { useRef, useState } from "react";
import {
  NodeDropTargets,
  StDag,
  useInsertionTargets,
  useStDag,
  type EditResult,
  type Graph,
  type Site,
} from "st-dag";
import { COMPLEX_GRAPH, defaultNode, DemoScene } from "./shared.tsx";

function cloneGraph(graph: Graph): Graph {
  return { nodes: graph.nodes.map((n) => ({ ...n })), edges: graph.edges.map((e) => ({ ...e })) };
}

function describeTarget(target: Site): string {
  if (target.kind === "main") return `主轴落点 ${target.key}`;
  return `分支落点 ${target.key}`;
}

interface InsertEditEvent {
  type: "insert";
  target: Site;
  nodeId: string;
  result: EditResult;
}

interface ExternalTargetsProps {
  active: boolean;
  createNode: (target: Site, dataTransfer: DataTransfer) => Graph["nodes"][number] | null;
  onEdit: (event: InsertEditEvent) => void;
}

/** 业务侧外部拖入：自己持有激活状态、创建节点并调用插入事务，画布只提供落点来源与显示 */
function ExternalTargets({ active, createNode, onEdit }: ExternalTargetsProps) {
  const dag = useStDag();
  const sites = useInsertionTargets(active);
  return (
    <NodeDropTargets
      sites={sites}
      mode="insert"
      onSiteDrop={(event, site) => {
        const node = createNode(site, event.dataTransfer);
        if (!node) return;
        void dag.insertNodeAtSite(site, node).then((result) => {
          onEdit({ type: "insert", target: site, nodeId: node.id, result });
        });
      }}
    />
  );
}

export default function EditingDemo() {
  const dropSequence = useRef(0);
  const [resetKey, setResetKey] = useState(0);
  const [graph, setGraph] = useState<Graph>(() => cloneGraph(COMPLEX_GRAPH));
  const [dragging, setDragging] = useState(false);

  const createNode = (_target: Site, dataTransfer: DataTransfer) => {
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
        <ExternalTargets
          active={dragging}
          createNode={createNode}
          onEdit={(event) => {
            setDragging(false);
            if (event.result.ok) setGraph(event.result.graph);
            console.log(describeTarget(event.target), event.nodeId, event.result.ok);
          }}
        />
      </StDag>
    </DemoScene>
  );
}
