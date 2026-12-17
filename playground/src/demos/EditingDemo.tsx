import { useMemo, useRef, useState } from "react";
import {
  OverlayPortal,
  StDag,
  ViewportPortal,
  getInsertionSites,
  useStDagContext,
  type StDagEditResult,
  type StDagEdge,
  type StDagGraph,
  type StDagHandle,
  type StDagNode,
} from "st-dag";
import { COMPLEX_GRAPH, defaultNode, Toolbar } from "./shared.tsx";

interface InsertTarget {
  kind: "edge" | "node-out" | "node-in";
  id: string;
  edgeIds: string[];
}

function cloneGraph(graph: StDagGraph): StDagGraph {
  return {
    nodes: graph.nodes.map((node) => ({ ...node })),
    edges: graph.edges.map((edge) => ({ ...edge })),
  };
}

function edgeKey(edge: StDagEdge): string {
  return edge.id ?? `${edge.source}->${edge.target}`;
}

function targetKey(target: Pick<InsertTarget, "kind" | "id">): string {
  return `${target.kind}:${target.id}`;
}

interface TargetMarkerProps {
  target: InsertTarget;
  left: number;
  top: number;
  label: string;
  active: boolean;
  onHover: (target: InsertTarget | null) => void;
  onDrop: (target: InsertTarget, payload: string) => void;
}

function TargetMarker({ target, left, top, label, active, onHover, onDrop }: TargetMarkerProps) {
  const key = targetKey(target);
  return (
    <div
      className={["demo-insert-target", active ? "demo-insert-target--active" : ""]
        .filter(Boolean)
        .join(" ")}
      data-testid="insert-target"
      data-insert-target={key}
      style={{ left, top }}
      title={label}
      onPointerDown={(event) => event.stopPropagation()}
      onClick={(event) => event.stopPropagation()}
      onDragOver={(event) => {
        event.preventDefault();
        event.stopPropagation();
        event.dataTransfer.dropEffect = "copy";
        onHover(target);
      }}
      onDragLeave={(event) => {
        if (
          event.relatedTarget instanceof Node &&
          event.currentTarget.contains(event.relatedTarget)
        ) {
          return;
        }
        onHover(null);
      }}
      onDrop={(event) => {
        event.preventDefault();
        event.stopPropagation();
        onDrop(target, event.dataTransfer.getData("text/plain"));
      }}
    >
      <span className="demo-insert-target__plus">+</span>
      <span className="demo-insert-target__hint">{label}</span>
    </div>
  );
}

/** 业务可自由控制哪些插入位置出现“+”目标；未提供的规则视为允许 */
interface InsertSiteRules {
  canSplitEdge?: (edge: StDagEdge) => boolean;
  canInsertAfterNode?: (node: StDagNode) => boolean;
  canInsertBeforeNode?: (node: StDagNode) => boolean;
}

interface InsertTargetsProps {
  active: boolean;
  hoverKey: string | null;
  rules?: InsertSiteRules;
  onHover: (target: InsertTarget | null) => void;
  onDrop: (target: InsertTarget, payload: string) => void;
}

/** 视口层插入目标：由库计算独占段/公共干线锚点，业务按规则过滤并渲染 */
function InsertTargets({ active, hoverKey, rules, onHover, onDrop }: InsertTargetsProps) {
  const { getLayoutSnapshot } = useStDagContext();
  if (!active) return null;
  const snapshot = getLayoutSnapshot();
  if (!snapshot) return null;

  const edgeById = new Map(snapshot.graph.edges.map((edge) => [edgeKey(edge), edge]));
  const nodeById = new Map(snapshot.graph.nodes.map((node) => [node.id, node]));
  const targets = getInsertionSites(snapshot).flatMap((site) => {
    if (site.kind === "edge") {
      const edge = edgeById.get(site.edgeId);
      if (!edge || rules?.canSplitEdge?.(edge) === false) return [];
      const target: InsertTarget = { kind: "edge", id: site.edgeId, edgeIds: [site.edgeId] };
      return [{ target, point: site.point }];
    }
    const node = nodeById.get(site.nodeId);
    if (!node) return [];
    const allowed =
      site.kind === "node-out"
        ? rules?.canInsertAfterNode?.(node) !== false
        : rules?.canInsertBeforeNode?.(node) !== false;
    if (!allowed) return [];
    const target: InsertTarget = { kind: site.kind, id: site.nodeId, edgeIds: site.edgeIds };
    return [{ target, point: site.point }];
  });
  const edgeCount = targets.filter(({ target }) => target.kind === "edge").length;

  return (
    <>
      <ViewportPortal>
        {targets.map(({ target, point }) => {
          const key = targetKey(target);
          return (
            <TargetMarker
              key={key}
              target={target}
              left={point.x}
              top={point.y}
              label={
                target.kind === "edge"
                  ? `拆边 ${target.id}`
                  : target.kind === "node-out"
                    ? `扇出后插入（节点 ${target.id}）`
                    : `扇入前插入（节点 ${target.id}）`
              }
              active={hoverKey === key}
              onHover={onHover}
              onDrop={onDrop}
            />
          );
        })}
      </ViewportPortal>
      <OverlayPortal>
        <div className="demo-insert-summary" data-testid="insert-anchor-summary">
          可见 + {targets.length}（边 {edgeCount} · 节点端口 {targets.length - edgeCount}）
        </div>
      </OverlayPortal>
    </>
  );
}

/** 编辑原型：业务侧拖拽 + 视口层插入目标，所有编辑都走 StDag 事务方法 */
export default function EditingDemo() {
  const dagRef = useRef<StDagHandle>(null);
  const dropSequence = useRef(0);
  const [resetKey, setResetKey] = useState(0);
  const [graph, setGraph] = useState<StDagGraph>(() => cloneGraph(COMPLEX_GRAPH));
  const [dragging, setDragging] = useState(false);
  const [forceShow, setForceShow] = useState(true);
  const [showEdgeTargets, setShowEdgeTargets] = useState(true);
  const [showGroupPorts, setShowGroupPorts] = useState(true);
  const [hideB3Edge, setHideB3Edge] = useState(false);
  const [hover, setHover] = useState<InsertTarget | null>(null);

  const pushLog = (message: string) => {
    console.log(message);
  };

  const makeDroppedNode = (payload: string): StDagNode => {
    if (payload === "duplicate-node") {
      return defaultNode("A", "重复 id", 120, 40);
    }
    dropSequence.current += 1;
    return defaultNode(`drop-${dropSequence.current}`, `新节点 ${dropSequence.current}`, 120, 40);
  };

  const commitResult = (label: string, nodeId: string, result: StDagEditResult | undefined) => {
    if (!result) {
      pushLog(`${label}：画布未就绪`);
      return;
    }
    if (!result.ok) {
      pushLog(`${label} 失败：${result.code}（${result.reason}）`);
      return;
    }
    setGraph(result.graph);
    pushLog(
      `${label}：插入 ${nodeId}，${result.graph.nodes.length} 节点 / ${result.graph.edges.length} 边`,
    );
  };

  const handleDropOnTarget = async (target: InsertTarget, payload: string) => {
    setHover(null);
    setDragging(false);
    if (payload !== "new-node" && payload !== "duplicate-node") return;
    const node = makeDroppedNode(payload);

    if (target.kind === "edge") {
      const result = await dagRef.current?.insertNodeOnEdge(target.id, node);
      commitResult(`拆边 ${target.id}`, node.id, result);
      return;
    }
    if (target.kind === "node-out") {
      const result = await dagRef.current?.insertNodeAfterNode(target.id, node);
      commitResult(`扇出后插入（节点 ${target.id}）`, node.id, result);
      return;
    }
    const result = await dagRef.current?.insertNodeBeforeNode(target.id, node);
    commitResult(`扇入前插入（节点 ${target.id}）`, node.id, result);
  };

  const edgeStates = useMemo(() => {
    if (!hover || hover.edgeIds.length === 0) return undefined;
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

  const siteRules: InsertSiteRules = {
    canSplitEdge: (edge) => showEdgeTargets && !(hideB3Edge && edgeKey(edge) === "A->B3"),
    canInsertAfterNode: () => showGroupPorts,
    canInsertBeforeNode: () => showGroupPorts,
  };

  return (
    <div className="demo-scene">
      <Toolbar>
        <div
          className="demo-palette-card"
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
        </div>
        <div
          className="demo-palette-card demo-palette-card--danger"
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
        </div>
        <label>
          <input
            type="checkbox"
            checked={forceShow}
            onChange={(event) => setForceShow(event.target.checked)}
          />
          强制显示 +
        </label>
        <label>
          <input
            type="checkbox"
            checked={showEdgeTargets}
            onChange={(event) => setShowEdgeTargets(event.target.checked)}
          />
          边目标
        </label>
        <label>
          <input
            type="checkbox"
            checked={showGroupPorts}
            onChange={(event) => setShowGroupPorts(event.target.checked)}
          />
          扇出/扇入端口
        </label>
        <label>
          <input
            type="checkbox"
            checked={hideB3Edge}
            onChange={(event) => setHideB3Edge(event.target.checked)}
          />
          隐藏 A→B3
        </label>
        <button type="button" onClick={reset}>
          重置
        </button>
      </Toolbar>
      <div className="demo-canvas">
        <StDag
          key={resetKey}
          ref={dagRef}
          nodes={graph.nodes}
          edges={graph.edges}
          fitView
          edgeStates={edgeStates}
          onGraphChange={(next) => {
            pushLog(`onGraphChange：${next.nodes.length} 节点 / ${next.edges.length} 边`);
          }}
        >
          <InsertTargets
            active={dragging || forceShow}
            hoverKey={hover ? targetKey(hover) : null}
            rules={siteRules}
            onHover={setHover}
            onDrop={handleDropOnTarget}
          />
        </StDag>
      </div>
    </div>
  );
}
