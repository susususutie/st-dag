import { useState } from "react";
import { StDag, type StDagGraph } from "st-dag";
import {
  DemoChips,
  DemoScene,
  defaultNode,
  edge,
  graph,
  sourceNode,
  targetNode,
} from "./shared.tsx";

interface Scenario {
  key: string;
  label: string;
  expect: string;
  graph: StDagGraph;
}

const K5_IDS = ["1", "2", "3", "4", "5"];
const K5_EDGES = K5_IDS.flatMap((source, index) =>
  K5_IDS.slice(index + 1).map((target) => edge(source, target)),
);

const SCENARIOS: Scenario[] = [
  {
    key: "multiple-sources",
    label: "多源",
    expect: "multiple-sources",
    graph: graph(
      [sourceNode("s1", "源 1"), sourceNode("s2", "源 2"), targetNode("t", "汇")],
      [edge("s1", "t"), edge("s2", "t")],
    ),
  },
  {
    key: "cycle",
    label: "有向环",
    expect: "cycle",
    graph: graph(
      [
        sourceNode("s", "开始"),
        defaultNode("a", "A"),
        defaultNode("b", "B"),
        targetNode("t", "结束"),
      ],
      [edge("s", "a"), edge("a", "b"), edge("b", "a"), edge("b", "t")],
    ),
  },
  {
    key: "non-planar",
    label: "非平面（K5）",
    expect: "non-planar",
    graph: graph(
      K5_IDS.map((id) => defaultNode(id, `K5-${id}`)),
      K5_EDGES,
    ),
  },
  {
    key: "not-st-planar",
    label: "非 st-planar",
    expect: "not-st-planar",
    graph: graph(
      ["s", "a", "b", "c", "d", "t"].map((id) =>
        id === "s" ? sourceNode(id, "源") : id === "t" ? targetNode(id, "汇") : defaultNode(id, id),
      ),
      [
        edge("s", "a"),
        edge("s", "c"),
        edge("a", "b"),
        edge("b", "c"),
        edge("c", "d"),
        edge("a", "d"),
        edge("b", "t"),
        edge("d", "t"),
      ],
    ),
  },
];

/** 校验：展示非法图示例（onInvalid 能力后续变更） */
export default function ValidationDemo() {
  const [activeKey, setActiveKey] = useState(SCENARIOS[0].key);
  const scenario = SCENARIOS.find((item) => item.key === activeKey) ?? SCENARIOS[0];

  return (
    <DemoScene
      actions={[
        <DemoChips
          key="scenarios"
          label="场景"
          value={activeKey}
          options={SCENARIOS.map((item) => ({ value: item.key, label: item.label }))}
          onChange={setActiveKey}
        />,
        <span key="expect">期望：{scenario.expect}</span>,
      ]}
    >
      <StDag
        key={scenario.key}
        nodes={scenario.graph.nodes}
        edges={scenario.graph.edges}
        fitView
        style={{ height: "100%" }}
      />
    </DemoScene>
  );
}
