import { useState } from "react";
import { StDag, type NodeDropTarget } from "st-dag";
import { COMPLEX_GRAPH, DemoCheckbox, DemoScene } from "./shared.tsx";

/** 移动落点筛选：拖拽节点时按开关过滤内置落点 */
export default function DragMoveDropPointsDemo() {
  const [serial, setSerial] = useState(true);
  const [branchEdge, setBranchEdge] = useState(true);
  const [branchMiddle, setBranchMiddle] = useState(true);

  const enabled: NodeDropTarget[] = [
    ...(serial ? (["serial"] as const) : []),
    ...(branchEdge ? (["branch-edge"] as const) : []),
    ...(branchMiddle ? (["branch-middle"] as const) : []),
  ];

  return (
    <DemoScene
      actions={[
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
      ]}
    >
      <StDag
        fitView
        defaultNodes={COMPLEX_GRAPH.nodes}
        defaultEdges={COMPLEX_GRAPH.edges}
        movable
        dropSites={{ enabled }}
      />
    </DemoScene>
  );
}
