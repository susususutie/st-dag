import { useRef, useState } from "react";
import { StDag, type StDagHandle, type StDagNode } from "st-dag";
import { DemoScene, defaultNode, edge, graph, sourceNode, targetNode } from "./shared.tsx";

const GRAPH = graph(
  [
    sourceNode("s", "开始"),
    defaultNode("a", "任务 A"),
    defaultNode("b", "任务 B"),
    defaultNode("x", "分支连接"),
    defaultNode("c", "任务 C"),
    defaultNode("d", "任务 D"),
    targetNode("t", "结束"),
  ] satisfies StDagNode[],
  [
    edge("s", "a"),
    edge("s", "b"),
    edge("a", "x"),
    edge("b", "x"),
    edge("x", "c"),
    edge("x", "d"),
    edge("c", "t"),
    edge("d", "t"),
  ],
);

const INITIAL_MESSAGE =
  "悬停节点显示删除按钮；删除 x 会生成空白连接点，删除单节点分支会自动合并为串行";

/** 节点删除：非受控用法（defaultNodes/defaultEdges）+ deletable 内置删除交互 */
export default function DeletionDemo() {
  const dagRef = useRef<StDagHandle>(null);
  const [resetKey, setResetKey] = useState(0);
  const [message, setMessage] = useState(INITIAL_MESSAGE);

  const deleteBatch = async () => {
    const result = await dagRef.current?.deleteNodes(["c", "d"]);
    if (!result) return;
    setMessage(
      result.ok
        ? `已通过 deleteNodes(["c", "d"]) 移除 c、d 所在并行分支`
        : `批量删除失败：${result.code}（${result.reason}）`,
    );
  };

  const reset = () => {
    setMessage(INITIAL_MESSAGE);
    setResetKey((key) => key + 1);
  };

  return (
    <DemoScene
      actions={[
        <button key="batch" type="button" onClick={() => void deleteBatch()}>
          API 删除 c、d
        </button>,
        <button key="reset" type="button" onClick={reset}>
          重置
        </button>,
        <span key="message">{message}</span>,
      ]}
    >
      <StDag
        key={resetKey}
        ref={dagRef}
        fitView
        defaultNodes={GRAPH.nodes}
        defaultEdges={GRAPH.edges}
        deletable
        canDeleteNode={(_node, structure) => !structure.isSource && !structure.isSink}
        onGraphChange={(next) => {
          setMessage(`图已更新：${next.nodes.length} 节点 / ${next.edges.length} 边`);
        }}
      />
    </DemoScene>
  );
}
