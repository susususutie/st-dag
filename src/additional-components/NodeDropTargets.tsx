import type {
  CSSProperties,
  DragEvent as ReactDragEvent,
  MouseEvent as ReactMouseEvent,
  PointerEvent as ReactPointerEvent,
  ReactNode,
} from "react";
import { useCallback, useEffect, useRef, useState } from "react";
import ViewportPortal from "../components/ViewportPortal.tsx";
import { useStDagContext } from "../contexts/StDagContext.tsx";
import useLatestRef from "../hooks/useLatestRef.ts";
import useStDag from "../hooks/useStDag.ts";
import useStDagSnapshot from "../hooks/useStDagSnapshot.ts";
import type { StDagEditResult, StDagInsertionSite } from "../types/canvas.ts";
import { getInsertionSites, getMoveTargets } from "../utils/insertion-sites.ts";
import { getNodeDragId, isNodeDrag } from "../utils/node-drag.ts";

export type NodeDropTargetsMode = "move" | "insert";

export interface NodeDropTargetsMarkerProps {
  className: string;
  "data-testid": string;
  "data-st-drop-target": string;
  "data-kind": string;
  "data-mode": NodeDropTargetsMode;
  "data-active": "true" | "false";
  style: CSSProperties;
  onPointerDown: (event: ReactPointerEvent<HTMLDivElement>) => void;
  onClick: (event: ReactMouseEvent<HTMLDivElement>) => void;
  onDragOver: (event: ReactDragEvent<HTMLDivElement>) => void;
  onDragLeave: (event: ReactDragEvent<HTMLDivElement>) => void;
  onDrop: (event: ReactDragEvent<HTMLDivElement>) => void;
}

export interface NodeDropTargetsRenderState {
  active: boolean;
  mode: NodeDropTargetsMode;
  key: string;
  markerProps: NodeDropTargetsMarkerProps;
  Marker: (props: { children?: ReactNode }) => ReactNode;
}

export interface NodeDropTargetsEditEvent {
  type: NodeDropTargetsMode;
  target: StDagInsertionSite;
  nodeId: string;
  result: StDagEditResult;
}

export type NodeDropTargetEnabled =
  | boolean
  | import("../types/canvas.ts").NodeDropTarget
  | import("../types/canvas.ts").NodeDropTarget[]
  | ((target: StDagInsertionSite, mode: NodeDropTargetsMode) => boolean);

export interface NodeDropTargetsProps {
  enabled?: NodeDropTargetEnabled;
  active?: boolean;
  createNode?: (
    target: StDagInsertionSite,
    dataTransfer: DataTransfer,
  ) => StDagNode | null | Promise<StDagNode | null>;
  markerSize?: number;
  forceMovingNodeId?: string | null;
  renderMarker?: (target: StDagInsertionSite, state: NodeDropTargetsRenderState) => ReactNode;
  onActiveChange?: (target: StDagInsertionSite | null) => void;
  onEdit?: (event: NodeDropTargetsEditEvent) => void;
}

import type { StDagNode } from "../types/st.ts";

const DEFAULT_PLUS = (
  <svg viewBox="0 0 12 12" aria-hidden="true" focusable="false">
    <path
      d="M6 2v8M2 6h8"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
    />
  </svg>
);

function resolveMarkerSize(value: number | undefined): number | undefined {
  if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) return undefined;
  return value;
}

function enabledTokens(value: NodeDropTargetsProps["enabled"]) {
  if (value === undefined) return { serial: true, cross: false };
  if (value === true) return { serial: true, cross: true };
  if (value === false) return { serial: false, cross: false };
  if (typeof value === "function") return { serial: true, cross: true };
  const list = Array.isArray(value) ? value : [value];
  return {
    serial: list.includes("serial"),
    cross: list.includes("branch-edge") || list.includes("branch-middle"),
  };
}

function matchesEnabled(
  value: NodeDropTargetsProps["enabled"],
  target: StDagInsertionSite,
  mode: NodeDropTargetsMode,
): boolean {
  if (value === undefined) return target.kind !== "branch";
  if (value === true) return true;
  if (value === false) return false;
  if (typeof value === "function") return value(target, mode);
  const list = Array.isArray(value) ? value : [value];
  if (target.kind === "main" || target.relation.scope === "branch-inner") {
    return list.includes("serial");
  }
  if (target.relation.scope === "cross-middle") return list.includes("branch-middle");
  return list.includes("branch-edge");
}

export default function NodeDropTargets({
  enabled = ["serial"],
  active = false,
  createNode,
  markerSize,
  forceMovingNodeId = null,
  renderMarker,
  onActiveChange,
  onEdit,
}: NodeDropTargetsProps) {
  const { uid, getLayoutSnapshot } = useStDagContext();
  const dag = useStDag();
  const storeSnapshot = useStDagSnapshot();
  const [movingNodeId, setMovingNodeId] = useState<string | null>(null);
  const [activeKey, setActiveKey] = useState<string | null>(null);
  const activeKeyRef = useRef<string | null>(null);
  const onActiveChangeRef = useLatestRef(onActiveChange);
  const onEditRef = useLatestRef(onEdit);
  const createNodeRef = useLatestRef(createNode);
  const effectiveMovingNodeId = movingNodeId ?? forceMovingNodeId;

  const setActiveSite = useCallback(
    (site: StDagInsertionSite | null) => {
      const key = site ? site.key : null;
      if (activeKeyRef.current === key) return;
      activeKeyRef.current = key;
      setActiveKey(key);
      onActiveChangeRef.current?.(site);
    },
    [onActiveChangeRef],
  );

  useEffect(() => {
    const root = document.getElementById(uid);
    if (!root) return;
    const handleDragStart = (event: DragEvent) => {
      const target = event.target;
      if (!(target instanceof Node) || !root.contains(target)) return;
      if (!isNodeDrag(event.dataTransfer)) return;
      const nodeId = getNodeDragId(event.dataTransfer);
      if (!nodeId) return;
      setMovingNodeId(nodeId);
      setActiveSite(null);
    };
    const handleDragEnd = () => {
      setMovingNodeId(null);
      setActiveSite(null);
    };
    document.addEventListener("dragstart", handleDragStart);
    document.addEventListener("dragend", handleDragEnd);
    return () => {
      document.removeEventListener("dragstart", handleDragStart);
      document.removeEventListener("dragend", handleDragEnd);
    };
  }, [setActiveSite, uid]);

  useEffect(() => {
    setActiveSite(null);
  }, [effectiveMovingNodeId, setActiveSite]);

  useEffect(() => {
    return () => {
      onActiveChangeRef.current?.(null);
    };
  }, [onActiveChangeRef]);

  const mode: NodeDropTargetsMode = effectiveMovingNodeId !== null ? "move" : "insert";
  const snapshot = storeSnapshot.layoutStatus?.certified ? getLayoutSnapshot() : null;
  const markerSizeValue = resolveMarkerSize(markerSize);
  const options = { markerSize: markerSizeValue, branchSlots: enabledTokens(enabled).cross };

  let rawSites: StDagInsertionSite[] = [];
  if (snapshot && (effectiveMovingNodeId !== null || (active && createNode !== undefined))) {
    rawSites =
      effectiveMovingNodeId !== null
        ? getMoveTargets(snapshot, effectiveMovingNodeId, options)
        : getInsertionSites(snapshot, options);
  }
  console.log(rawSites);
  const sites = rawSites.filter((site) => matchesEnabled(enabled, site, mode));

  const moveNode = (nodeId: string, target: StDagInsertionSite): Promise<StDagEditResult> => {
    if (target.kind === "branch" && target.relation.scope === "branch-inner") {
      const edgeId = target.relation.edgeIds?.[0];
      if (!edgeId) {
        return Promise.resolve({ ok: false, code: "invalid-graph", reason: "分支内落点缺少边" });
      }
      return dag.moveNodeToEdge(nodeId, edgeId);
    }
    if (target.kind === "main") {
      if (target.relation.scope === "edge") {
        return dag.moveNodeToEdge(nodeId, target.relation.edgeIds[0]);
      }
      // port: anchorNodeId（隐藏 junction 合并端口）→ 插入其后；
      // to 为节点 → 插入该节点前；否则 from 为节点 → 插入其后
      if (target.relation.anchorNodeId) {
        return dag.moveNodeAfterNode(nodeId, target.relation.anchorNodeId);
      }
      if (typeof target.endpoints.to === "string") {
        return dag.moveNodeBeforeNode(nodeId, target.endpoints.to);
      }
      if (typeof target.endpoints.from === "string") {
        return dag.moveNodeAfterNode(nodeId, target.endpoints.from);
      }
      return Promise.resolve({
        ok: false,
        code: "invalid-graph",
        reason: "端口落点缺少可定位节点",
      });
    }
    if (target.relation.anchorNodeId) {
      return dag.moveNodeToParallelAnchor(
        nodeId,
        target.relation.anchorNodeId,
        target.between[1] ?? 0,
      );
    }
    return dag.moveNodeToParallelBranch(
      nodeId,
      target.endpoints.from,
      target.endpoints.to,
      target.between[1] ?? 0,
    );
  };

  const insertNode = (target: StDagInsertionSite, node: StDagNode): Promise<StDagEditResult> => {
    if (target.kind === "branch" && target.relation.scope === "branch-inner") {
      const edgeId = target.relation.edgeIds?.[0];
      if (!edgeId) {
        return Promise.resolve({ ok: false, code: "invalid-graph", reason: "分支内落点缺少边" });
      }
      return dag.insertNodeOnEdge(edgeId, node);
    }
    if (target.kind === "main") {
      if (target.relation.scope === "edge") {
        return dag.insertNodeOnEdge(target.relation.edgeIds[0], node);
      }
      if (target.relation.anchorNodeId) {
        return dag.insertNodeAfterNode(target.relation.anchorNodeId, node);
      }
      if (typeof target.endpoints.to === "string") {
        return dag.insertNodeBeforeNode(target.endpoints.to, node);
      }
      if (typeof target.endpoints.from === "string") {
        return dag.insertNodeAfterNode(target.endpoints.from, node);
      }
      return Promise.resolve({
        ok: false,
        code: "invalid-graph",
        reason: "端口落点缺少可定位节点",
      });
    }
    if (target.relation.anchorNodeId) {
      return dag.insertNodeParallelToNode(
        target.relation.anchorNodeId,
        node,
        target.between[1] ?? 0,
      );
    }
    return dag.insertParallelBranch(
      target.endpoints.from,
      target.endpoints.to,
      node,
      target.between[1] ?? 0,
    );
  };

  const handleDragOver = (
    event: ReactDragEvent<HTMLDivElement>,
    site: StDagInsertionSite,
    key: string,
  ) => {
    if (mode === "move") {
      if (!isNodeDrag(event.dataTransfer)) return;
      event.preventDefault();
      event.stopPropagation();
      event.dataTransfer.dropEffect = "move";
    } else {
      if (isNodeDrag(event.dataTransfer) || !createNodeRef.current) return;
      event.preventDefault();
      event.stopPropagation();
      event.dataTransfer.dropEffect = "copy";
    }
    if (activeKeyRef.current !== key) setActiveSite(site);
  };

  const handleDrop = (event: ReactDragEvent<HTMLDivElement>, site: StDagInsertionSite) => {
    if (mode === "move") {
      if (!isNodeDrag(event.dataTransfer)) return;
      event.preventDefault();
      event.stopPropagation();
      const nodeId = getNodeDragId(event.dataTransfer) ?? effectiveMovingNodeId;
      if (!nodeId) return;
      setActiveSite(null);
      setMovingNodeId(null);
      const pending = moveNode(nodeId, site);
      void pending.then((result) => {
        onEditRef.current?.({ type: "move", target: site, nodeId, result });
      });
      return;
    }

    if (isNodeDrag(event.dataTransfer)) return;
    const create = createNodeRef.current;
    if (!create) return;
    event.preventDefault();
    event.stopPropagation();
    setActiveSite(null);
    const pending = create(site, event.dataTransfer);
    void Promise.resolve(pending).then(async (node) => {
      if (!node) return;
      const result = await insertNode(site, node);
      onEditRef.current?.({ type: "insert", target: site, nodeId: node.id, result });
    });
  };

  return (
    <ViewportPortal>
      {sites.map((site) => {
        const key = site.key;
        const isActive = activeKey === key;
        const style: CSSProperties = { left: site.point.x, top: site.point.y };
        if (markerSizeValue !== undefined) {
          Object.assign(style, { "--st-drop-target-size": `${markerSizeValue}px` });
        }
        const markerProps: NodeDropTargetsMarkerProps = {
          className: "st__drop-target",
          "data-testid": "st-drop-target",
          "data-st-drop-target": key,
          "data-kind": site.kind,
          "data-mode": mode,
          "data-active": isActive ? "true" : "false",
          style,
          onPointerDown: (event) => event.stopPropagation(),
          onClick: (event) => event.stopPropagation(),
          onDragOver: (event) => handleDragOver(event, site, key),
          onDragLeave: (event) => {
            if (
              event.relatedTarget instanceof Node &&
              event.currentTarget.contains(event.relatedTarget)
            ) {
              return;
            }
            if (activeKeyRef.current === key) setActiveSite(null);
          },
          onDrop: (event) => handleDrop(event, site),
        };
        return (
          <div key={key}>
            {site.kind === "branch" && (
              <svg
                className="st__branch-preview"
                data-active={isActive ? "true" : "false"}
                width="1"
                height="1"
              >
                <polyline points={site.previewPath.map((p) => `${p.x},${p.y}`).join(" ")} />
              </svg>
            )}
            {renderMarker ? (
              renderMarker(site, {
                active: isActive,
                mode,
                key,
                markerProps,
                Marker: ({ children }) => <div {...markerProps}>{children}</div>,
              })
            ) : (
              <div {...markerProps}>{DEFAULT_PLUS}</div>
            )}
          </div>
        );
      })}
    </ViewportPortal>
  );
}
