import { useState } from "react";
import { NodeDropTargets, StDag, type NodeDropTarget, type StDagGraph } from "st-dag";
import { COMPLEX_GRAPH, DemoCheckbox, DemoScene, DemoSelect } from "./shared.tsx";

function cloneGraph(value: StDagGraph): StDagGraph {
  return { nodes: value.nodes.map((n) => ({ ...n })), edges: value.edges.map((e) => ({ ...e })) };
}

/** 节点落点调试：选择节点后强制显示其可落点 */
export default function DragMoveDropPointsDemo() {
  const [value, setValue] = useState<StDagGraph>(() => cloneGraph(COMPLEX_GRAPH));
  const [debugNodeId, setDebugNodeId] = useState("");
  const [serial, setSerial] = useState(true);
  const [branchEdge, setBranchEdge] = useState(true);
  const [branchMiddle, setBranchMiddle] = useState(true);

  const debugInsertMode = debugNodeId === "__all_insert__";
  const forceMovingNodeId = debugNodeId && !debugInsertMode ? debugNodeId : null;
  const movableNodes = value.nodes.filter(
    (n) =>
      n.interactive !== false &&
      n.type !== "junction" &&
      n.type !== "source" &&
      n.type !== "target",
  );
  const enabled: NodeDropTarget[] = [
    ...(serial ? (["serial"] as const) : []),
    ...(branchEdge ? (["branch-edge"] as const) : []),
    ...(branchMiddle ? (["branch-middle"] as const) : []),
  ];

  return (
    <DemoScene
      actions={[
        <DemoSelect key="debug" label="调试落点" value={debugNodeId} onChange={setDebugNodeId}>
          <option value="">无</option>
          <option value="__all_insert__">全部插入点</option>
          {movableNodes.map((n) => (
            <option key={n.id} value={n.id}>
              节点 {n.id}
            </option>
          ))}
        </DemoSelect>,
        <DemoCheckbox key="serial" label="serial" checked={serial} onChange={setSerial} />,
        <DemoCheckbox
          key="branch-edge"
          label="branch-edge"
          checked={branchEdge}
          onChange={setBranchEdge}
        />,
        <DemoCheckbox
          key="branch-middle"
          label="branch-middle"
          checked={branchMiddle}
          onChange={setBranchMiddle}
        />,
        <button key="reset" type="button" onClick={() => setValue(cloneGraph(COMPLEX_GRAPH))}>
          重置
        </button>,
      ]}
    >
      <StDag nodes={value.nodes} edges={value.edges} movable fitView onGraphChange={setValue}>
        <NodeDropTargets
          active={debugInsertMode}
          createNode={debugInsertMode ? () => null : undefined}
          forceMovingNodeId={forceMovingNodeId}
          enabled={enabled}
        />
      </StDag>
    </DemoScene>
  );
}
