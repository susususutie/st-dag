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
import { PORTAL_GRAPH, Toolbar } from "./shared.tsx";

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
    <div className="demo-scene">
      <Toolbar>
        <label className="demo-toolbar-label">
          <input
            type="checkbox"
            checked={showRegion}
            onChange={(event) => setShowRegion(event.target.checked)}
          />
          分组框
        </label>
        <label className="demo-toolbar-label">
          <input
            type="checkbox"
            checked={showNote}
            onChange={(event) => setShowNote(event.target.checked)}
          />
          节点注释
        </label>
        <label className="demo-toolbar-label">
          <input
            type="checkbox"
            checked={showAction}
            onChange={(event) => setShowAction(event.target.checked)}
          />
          交互按钮
        </label>
      </Toolbar>
      <div className="demo-canvas">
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
      </div>
    </div>
  );
}
