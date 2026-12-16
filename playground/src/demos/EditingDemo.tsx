import { useRef, useState } from "react";
import {
  StDag,
  type StDagEditResult,
  type StDagExternalDropParams,
  type StDagGraph,
  type StDagHandle,
  type StDagNode,
} from "st-dag";
import { EDITING_GRAPH, Toolbar, defaultNode } from "./shared.tsx";

function describeResult(result: StDagEditResult | undefined): string {
  if (!result) return "画布尚未就绪";
  if (result.ok) return `成功：${result.graph.nodes.length} 节点 / ${result.graph.edges.length} 边`;
  return `失败（${result.code}）：${result.reason}`;
}

/** 编辑：外部拖入插入、链式移动、失败回滚、受控/非受控切换 */
export default function EditingDemo() {
  const canvasRef = useRef<StDagHandle>(null);
  const [graphState, setGraphState] = useState<StDagGraph>(EDITING_GRAPH);

  const dropSequence = useRef(0);
  const manualSequence = useRef(0);

  const handleGraphChange = (next: StDagGraph) => {
    console.log(`onGraphChange：${next.nodes.length} 节点 / ${next.edges.length} 边`);
  };

  const handleDrop = ({ edgeId, dataTransfer }: StDagExternalDropParams): StDagNode => {
    if (dataTransfer.getData("text/plain") === "duplicate-node") {
      console.log(`拖入边 ${edgeId}：节点 id "a" 已存在，提交后回滚`);
      return defaultNode("a", "重复 id");
    }
    dropSequence.current += 1;
    console.log(`拖入边 ${edgeId}：插入 drop-${dropSequence.current}`);
    return defaultNode(`drop-${dropSequence.current}`, `拖入节点 ${dropSequence.current}`);
  };

  const insertManual = async () => {
    manualSequence.current += 1;
    const result = await canvasRef.current?.insertNodeOnEdge(
      "s->x",
      defaultNode(`manual-${manualSequence.current}`, `手动插入 ${manualSequence.current}`),
    );
    console.log(`insertNodeOnEdge：${describeResult(result)}`);
  };

  const insertDuplicate = async () => {
    const result = await canvasRef.current?.insertNodeOnEdge("s->x", defaultNode("a", "重复 id"));
    console.log(`insertNodeOnEdge（重复 id）：${describeResult(result)}`);
  };

  const moveChainNode = async () => {
    const result = await canvasRef.current?.moveNodeToEdge("a", "s->x");
    console.log(`moveNodeToEdge：${describeResult(result)}`);
  };

  const reset = () => {
    dropSequence.current = 0;
    manualSequence.current = 0;
    setGraphState({ nodes: [...EDITING_GRAPH.nodes], edges: [...EDITING_GRAPH.edges] });
    console.log("已重置为初始图");
  };

  return (
    <div className="demo-scene">
      <Toolbar>
        <button type="button" onClick={() => void insertManual()}>
          插入新节点到 s-&gt;x
        </button>
        <button type="button" onClick={() => void insertDuplicate()}>
          插入重复 id（回滚）
        </button>
        <button type="button" onClick={() => void moveChainNode()}>
          移动链式节点 A 到 s-&gt;x
        </button>
        <button
          type="button"
          onClick={() => {
            const current = canvasRef.current?.getGraph();
            console.log(
              current
                ? `当前图：${current.nodes.length} 节点 / ${current.edges.length} 边`
                : "画布尚未就绪",
            );
          }}
        >
          读取当前图
        </button>
        <button type="button" onClick={reset}>
          重置
        </button>
      </Toolbar>
      <div className="demo-canvas">
        <StDag
          ref={canvasRef}
          nodes={graphState.nodes}
          edges={graphState.edges}
          nodeGap={28}
          fitView
          style={{ height: "100%" }}
          onGraphChange={handleGraphChange}
          onExternalDrop={handleDrop}
        />
      </div>
    </div>
  );
}
