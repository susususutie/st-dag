import { useMemo, useState } from "react";
import {
  NodeDragHandle,
  NodeDropTargets,
  StDag,
  type StDagGraph,
  type StDagInsertionSite,
  type StDagNodeDragSource,
  type StDagNodeProps,
} from "st-dag";
import { DemoCheckbox, DemoChips, DemoScene, defaultNode, edge, graph } from "./shared.tsx";

const INITIAL: StDagGraph = graph(
  [
    { id: "s", type: "source", data: { label: "s" } },
    defaultNode("x"),
    defaultNode("a"),
    defaultNode("b"),
    defaultNode("c"),
    defaultNode("d"),
    { id: "t", type: "target", data: { label: "t" } },
  ],
  [
    edge("s", "x"),
    edge("x", "a"),
    edge("a", "b"),
    edge("a", "c"),
    edge("b", "d"),
    edge("c", "d"),
    edge("d", "t"),
  ],
);

function cloneGraph(value: StDagGraph): StDagGraph {
  return { nodes: value.nodes.map((n) => ({ ...n })), edges: value.edges.map((e) => ({ ...e })) };
}

function describeTarget(target: StDagInsertionSite): string {
  if (target.kind === "edge") return `边 ${target.edgeId}`;
  if (target.kind === "branch-slot") return `并行分支 ${target.sourceId}->${target.sinkId}`;
  return target.kind === "node-out" ? `节点 ${target.nodeId} 后` : `节点 ${target.nodeId} 前`;
}

function MoveNode({ id, data, movable, dragSource }: StDagNodeProps) {
  const label = typeof data.label === "string" ? data.label : id;
  const [clicked, setClicked] = useState(false);
  return (
    <div className="demo-move-node">
      {movable && dragSource === "handle" && <NodeDragHandle nodeId={id} />}
      <span>{label}</span>
      {movable && (
        <button
          type="button"
          className="demo-move-node__action"
          onClick={() => setClicked((value) => !value)}
        >
          {clicked ? "已点" : "详情"}
        </button>
      )}
      {movable && (
        <span className="demo-move-node__hint">
          {dragSource === "node" ? "整节点可拖" : "拖拽抓手"}
        </span>
      )}
    </div>
  );
}

/** 画布内节点拖拽移动：内置目标渲染 + 编辑事务，松手后自动重排 */
export default function MoveDemo() {
  const [resetKey, setResetKey] = useState(0);
  const [value, setValue] = useState<StDagGraph>(() => cloneGraph(INITIAL));
  const [message, setMessage] = useState("拖拽中间节点到 + 目标");
  const [dragMode, setDragMode] = useState<StDagNodeDragSource>("handle");
  const [showGroupBranchEdge, setShowGroupBranchEdge] = useState(true);
  const [showGroupBranchMiddle, setShowGroupBranchMiddle] = useState(true);
  const [showSerialBranch, setShowSerialBranch] = useState(true);

  const nodeTypes = useMemo(() => ({ default: MoveNode, source: MoveNode, target: MoveNode }), []);
  const nodes = useMemo(
    () => value.nodes.map((node) => ({ ...node, dragSource: dragMode })),
    [dragMode, value.nodes],
  );

  const reset = () => {
    setValue(cloneGraph(INITIAL));
    setMessage("已重置");
    setResetKey((key) => key + 1);
  };

  return (
    <DemoScene
      actions={[
        <DemoChips
          key="mode"
          label="拖拽方式"
          value={dragMode}
          options={[
            { value: "handle", label: "仅抓手" },
            { value: "node", label: "整节点" },
          ]}
          onChange={setDragMode}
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
        <button key="reset" type="button" onClick={reset}>
          重置
        </button>,
        <span key="msg">{message}</span>,
      ]}
    >
      <StDag
        key={resetKey}
        nodes={nodes}
        edges={value.edges}
        nodeTypes={nodeTypes}
        movable
        fitView
        onGraphChange={(next) => setValue(next)}
      >
        <NodeDropTargets
          enabled={(target) => {
            if (target.kind === "branch-slot") {
              if (target.variant === "serial") return showSerialBranch;
              return target.slotRole === "middle" ? showGroupBranchMiddle : showGroupBranchEdge;
            }
            return true;
          }}
          onEdit={({ target, nodeId, result }) => {
            setMessage(
              result.ok
                ? `移动 ${nodeId} 到${describeTarget(target)} 成功`
                : `移动 ${nodeId} 失败：${result.code}（${result.reason}）`,
            );
          }}
        />
      </StDag>
    </DemoScene>
  );
}
