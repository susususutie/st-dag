import { useState } from "react";
import {
  Background,
  StDag,
  ViewportPortal,
  getNodesBounds,
  useLayoutStatus,
  useNode,
  useNodes,
  useStDag,
} from "st-dag";
import { PORTAL_GRAPH, DemoCheckbox, DemoScene } from "./shared.tsx";

function BranchRegion() {
  const status = useLayoutStatus();
  const nodes = useNodes().filter((node) => node.id === "a" || node.id === "b");
  if (!status?.certified) return null;
  const bounds = getNodesBounds(nodes);
  if (!bounds) return null;
  const padding = 16;

  return (
    <div
      className="demo-portal-region"
      style={{
        left: bounds.x - padding,
        top: bounds.y - padding,
        width: bounds.width + padding * 2,
        height: bounds.height + padding * 2,
      }}
    >
      <span className="demo-portal-region-label">并行分支</span>
    </div>
  );
}

function NodeNote() {
  const status = useLayoutStatus();
  const node = useNode("a");
  if (!status?.certified || !node) return null;
  const rect = getNodesBounds([node]);
  if (!rect) return null;

  return (
    <div className="demo-portal-note" style={{ left: rect.x, top: rect.y - 46 }}>
      审批 A · 节点注释
    </div>
  );
}

function WorldAction() {
  const status = useLayoutStatus();
  const node = useNode("c");
  const dag = useStDag();
  if (!status?.certified || !node) return null;
  const rect = getNodesBounds([node]);
  if (!rect) return null;

  return (
    <button
      type="button"
      className="demo-portal-world-btn"
      style={{ left: rect.x + rect.width / 2, top: rect.y + rect.height + 14 }}
      onPointerDown={(event) => event.stopPropagation()}
      onClick={(event) => {
        event.stopPropagation();
        dag.selectNode(node.id);
      }}
    >
      选中汇合节点
    </button>
  );
}

/** ViewportPortal：图坐标层，内容随画布平移缩放 */
export default function ViewportPortalDemo() {
  const [showRegion, setShowRegion] = useState(true);
  const [showNote, setShowNote] = useState(true);
  const [showAction, setShowAction] = useState(true);

  return (
    <DemoScene
      actions={[
        <DemoCheckbox key="region" label="分组框" checked={showRegion} onChange={setShowRegion} />,
        <DemoCheckbox key="note" label="节点注释" checked={showNote} onChange={setShowNote} />,
        <DemoCheckbox
          key="action"
          label="交互按钮"
          checked={showAction}
          onChange={setShowAction}
        />,
      ]}
    >
      <StDag
        defaultNodes={PORTAL_GRAPH.nodes}
        defaultEdges={PORTAL_GRAPH.edges}
        fitView
        style={{ height: "100%" }}
      >
        <Background variant="dots" />
        <ViewportPortal>
          {showRegion && <BranchRegion />}
          {showNote && <NodeNote />}
          {showAction && <WorldAction />}
        </ViewportPortal>
      </StDag>
    </DemoScene>
  );
}
