import { useState } from "react";
import {
  Background,
  NodeToolbar,
  StDag,
  type NodeToolbarAlign,
  type NodeToolbarPosition,
} from "st-dag";
import { BASIC_GRAPH, DemoRange, DemoScene, DemoSelect } from "./shared.tsx";

const DIRECTIONS = ["LR", "RL", "TB", "BT"] as const;
const POSITIONS: NodeToolbarPosition[] = ["before", "after", "cross-start", "cross-end"];
const ALIGNS: NodeToolbarAlign[] = ["start", "center", "end"];
const NODE_IDS = BASIC_GRAPH.nodes.map((n) => n.id);

/** NodeToolbar：节点附近的工具栏 */
export default function NodeToolbarDemo() {
  const [nodeId, setNodeId] = useState<string>("");
  const [isVisible, setIsVisible] = useState<"auto" | "true" | "false">("auto");
  const [direction, setDirection] = useState<(typeof DIRECTIONS)[number]>("LR");
  const [position, setPosition] = useState<NodeToolbarPosition>("cross-start");
  const [align, setAlign] = useState<NodeToolbarAlign>("center");
  const [offset, setOffset] = useState(10);

  const visibleProp = isVisible === "auto" ? undefined : isVisible === "true";

  return (
    <DemoScene
      actions={[
        <DemoSelect key="nodeId" label="nodeId" value={nodeId} onChange={setNodeId}>
          <option value="">(选中节点)</option>
          {NODE_IDS.map((id) => (
            <option key={id} value={id}>
              {id}
            </option>
          ))}
        </DemoSelect>,
        <DemoSelect
          key="direction"
          label="direction"
          value={direction}
          onChange={(v) => setDirection(v as (typeof DIRECTIONS)[number])}
        >
          {DIRECTIONS.map((d) => (
            <option key={d} value={d}>
              {d}
            </option>
          ))}
        </DemoSelect>,
        <DemoSelect
          key="isVisible"
          label="isVisible"
          value={isVisible}
          onChange={(v) => setIsVisible(v as "auto" | "true" | "false")}
        >
          <option value="auto">auto</option>
          <option value="true">true</option>
          <option value="false">false</option>
        </DemoSelect>,
        <DemoSelect
          key="position"
          label="position"
          value={position}
          onChange={(v) => setPosition(v as NodeToolbarPosition)}
        >
          {POSITIONS.map((p) => (
            <option key={p} value={p}>
              {p}
            </option>
          ))}
        </DemoSelect>,
        <DemoSelect
          key="align"
          label="align"
          value={align}
          onChange={(v) => setAlign(v as NodeToolbarAlign)}
        >
          {ALIGNS.map((a) => (
            <option key={a} value={a}>
              {a}
            </option>
          ))}
        </DemoSelect>,
        <DemoRange
          key="offset"
          label="offset"
          min={0}
          max={40}
          value={offset}
          onChange={setOffset}
        />,
      ]}
    >
      <StDag
        defaultNodes={BASIC_GRAPH.nodes}
        defaultEdges={BASIC_GRAPH.edges}
        direction={direction}
        fitView
        style={{ height: "100%" }}
      >
        <Background variant="dots" />
        <NodeToolbar
          nodeId={nodeId || undefined}
          isVisible={visibleProp}
          position={position}
          align={align}
          offset={offset}
        >
          <div className="demo-node-toolbar">
            <button type="button">编辑</button>
            <button type="button">删除</button>
          </div>
        </NodeToolbar>
      </StDag>
    </DemoScene>
  );
}
