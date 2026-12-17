import { useRef, useState } from "react";
import { StDag, type StDagExternalDropParams, type StDagNode } from "st-dag";
import { EDITING_GRAPH, Toolbar, defaultNode } from "./shared.tsx";

/** 编辑：外部拖入插入（非受控），状态由 StDag 内部管理 */
export default function EditingDemo() {
  const [resetKey, setResetKey] = useState(0);
  const dropSequence = useRef(0);

  const handleDrop = ({ edgeId, dataTransfer }: StDagExternalDropParams): StDagNode => {
    if (dataTransfer.getData("text/plain") === "duplicate-node") {
      console.log(`拖入边 ${edgeId}：节点 id "a" 已存在，提交后回滚`);
      return defaultNode("a", "重复 id");
    }
    dropSequence.current += 1;
    console.log(`拖入边 ${edgeId}：插入 drop-${dropSequence.current}`);
    return defaultNode(`drop-${dropSequence.current}`, `拖入节点 ${dropSequence.current}`);
  };

  const reset = () => {
    dropSequence.current = 0;
    setResetKey((k) => k + 1);
    console.log("已重置为初始图");
  };

  return (
    <div className="demo-scene">
      <Toolbar>
        <button
          type="button"
          draggable
          onDragStart={(e) => e.dataTransfer.setData("text/plain", "default-node")}
        >
          拖动插入
        </button>
        <button type="button" onClick={reset}>
          重置
        </button>
      </Toolbar>
      <div className="demo-canvas">
        <StDag
          key={resetKey}
          defaultNodes={EDITING_GRAPH.nodes}
          defaultEdges={EDITING_GRAPH.edges}
          nodeGap={28}
          fitView
          style={{ height: "100%" }}
          onExternalDrop={handleDrop}
        />
      </div>
    </div>
  );
}
