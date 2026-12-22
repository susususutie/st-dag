import { useMemo, useRef, useState } from "react";
import { NodeDropTargets, StDag, type StDagGraph, type StDagInsertionSite } from "st-dag";
import { COMPLEX_GRAPH, defaultNode, DemoCheckbox, DemoScene } from "./shared.tsx";

function cloneGraph(graph: StDagGraph): StDagGraph {
  return {
    nodes: graph.nodes.map((node) => ({ ...node })),
    edges: graph.edges.map((edge) => ({ ...edge })),
  };
}

function describeTarget(target: StDagInsertionSite): string {
  if (target.kind === "edge") return `拆边 ${target.edgeId}`;
  if (target.kind === "branch-slot")
    return `新增并行分支（${target.sourceId} -> ${target.sinkId}）`;
  return target.kind === "node-out"
    ? `扇出后插入（节点 ${target.nodeId}）`
    : `扇入前插入（节点 ${target.nodeId}）`;
}

/** 画布外拖入新增节点：调色板拖拽 + 内置插入目标渲染 + 事务插入 */
export default function EditingDemo() {
  const dropSequence = useRef(0);
  const [resetKey, setResetKey] = useState(0);
  const [graph, setGraph] = useState<StDagGraph>(() => cloneGraph(COMPLEX_GRAPH));
  const [dragging, setDragging] = useState(false);
  const [forceShow, setForceShow] = useState(true);
  const [showEdgeTargets, setShowEdgeTargets] = useState(true);
  const [showGroupPorts, setShowGroupPorts] = useState(true);
  const [showGroupBranchEdge, setShowGroupBranchEdge] = useState(true);
  const [showGroupBranchMiddle, setShowGroupBranchMiddle] = useState(true);
  const [showSerialBranch, setShowSerialBranch] = useState(true);
  const [hideB3Edge, setHideB3Edge] = useState(false);
  const [hover, setHover] = useState<StDagInsertionSite | null>(null);

  const pushLog = (message: string) => {
    console.log(message);
  };

  const createNode = (_target: StDagInsertionSite, dataTransfer: DataTransfer) => {
    const payload = dataTransfer.getData("text/plain");
    if (payload === "duplicate-node") return defaultNode("A", 120, 40);
    if (payload !== "new-node") return null;
    dropSequence.current += 1;
    return defaultNode(`drop-${dropSequence.current}`, 120, 40);
  };

  const edgeStates = useMemo(() => {
    if (!hover) return undefined;
    if (hover.kind === "edge") return { [hover.edgeId]: "insert-target" };
    if (hover.kind === "branch-slot") return undefined;
    if (hover.edgeIds.length === 0) return undefined;
    return Object.fromEntries(hover.edgeIds.map((id) => [id, "insert-target"]));
  }, [hover]);

  const reset = () => {
    dropSequence.current = 0;
    setGraph(cloneGraph(COMPLEX_GRAPH));
    setHover(null);
    setDragging(false);
    pushLog("已重置");
    setResetKey((key) => key + 1);
  };

  return (
    <DemoScene
      actions={[
        <button
          key="new"
          type="button"
          draggable
          data-testid="palette-new"
          onDragStart={(event) => {
            event.dataTransfer.setData("text/plain", "new-node");
            event.dataTransfer.effectAllowed = "copy";
            setDragging(true);
          }}
          onDragEnd={() => {
            setDragging(false);
            setHover(null);
          }}
        >
          新节点
        </button>,
        <button
          key="dup"
          type="button"
          draggable
          data-testid="palette-duplicate"
          onDragStart={(event) => {
            event.dataTransfer.setData("text/plain", "duplicate-node");
            event.dataTransfer.effectAllowed = "copy";
            setDragging(true);
          }}
          onDragEnd={() => {
            setDragging(false);
            setHover(null);
          }}
        >
          重复 id "A"（应回滚）
        </button>,
        <DemoCheckbox key="force" label="强制显示 +" checked={forceShow} onChange={setForceShow} />,
        <DemoCheckbox
          key="edges"
          label="边目标"
          checked={showEdgeTargets}
          onChange={setShowEdgeTargets}
        />,
        <DemoCheckbox
          key="ports"
          label="扇出/扇入端口"
          checked={showGroupPorts}
          onChange={setShowGroupPorts}
        />,
        <DemoCheckbox
          key="group-edge"
          label="并行组上下"
          checked={showGroupBranchEdge}
          onChange={setShowGroupBranchEdge}
        />,
        <DemoCheckbox
          key="group-middle"
          label="并行组中间"
          checked={showGroupBranchMiddle}
          onChange={setShowGroupBranchMiddle}
        />,
        <DemoCheckbox
          key="serial-branch"
          label="串行节点上下"
          checked={showSerialBranch}
          onChange={setShowSerialBranch}
        />,
        <DemoCheckbox
          key="hideB3"
          label="隐藏 A→B3"
          checked={hideB3Edge}
          onChange={setHideB3Edge}
        />,
        <button key="reset" type="button" onClick={reset}>
          重置
        </button>,
      ]}
    >
      <StDag
        key={resetKey}
        nodes={graph.nodes}
        edges={graph.edges}
        fitView
        edgeStates={edgeStates}
        onGraphChange={(next) => {
          pushLog(`onGraphChange：${next.nodes.length} 节点 / ${next.edges.length} 边`);
        }}
      >
        <NodeDropTargets
          active={dragging || forceShow}
          enabled={(target, mode) => {
            if (mode !== "insert") return false;
            if (target.kind === "edge")
              return showEdgeTargets && !(hideB3Edge && target.edgeId === "A->B3");
            if (target.kind === "branch-slot") {
              if (target.variant === "serial") return showSerialBranch;
              return target.slotRole === "middle" ? showGroupBranchMiddle : showGroupBranchEdge;
            }
            return showGroupPorts;
          }}
          createNode={createNode}
          onActiveChange={setHover}
          onEdit={({ target, nodeId, result }) => {
            setHover(null);
            setDragging(false);
            if (!result.ok) {
              pushLog(`${describeTarget(target)} 失败：${result.code}（${result.reason}）`);
              return;
            }
            setGraph(result.graph);
            pushLog(
              `${describeTarget(target)}：插入 ${nodeId}，${result.graph.nodes.length} 节点 / ${result.graph.edges.length} 边`,
            );
          }}
        />
      </StDag>
    </DemoScene>
  );
}
