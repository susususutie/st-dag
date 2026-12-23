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
import type { StDagNode } from "../types/st.ts";
import {
  getInsertionSiteKey,
  getInsertionSites,
  getMoveTargets,
} from "../utils/insertion-sites.ts";
import { getNodeDragId, isNodeDrag } from "../utils/node-drag.ts";

export type NodeDropTargetsMode = "move" | "insert";

export interface NodeDropTargetsMarkerProps {
  className: string;
  "data-testid": string;
  "data-st-drop-target": string;
  "data-kind": StDagInsertionSite["kind"];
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
  /** 便捷 wrapper：自动绑定 markerProps */
  Marker: (props: { children?: ReactNode }) => ReactNode;
}

export interface NodeDropTargetsEditEvent {
  /** move：画布内移动节点；insert：画布外拖入新增节点 */
  type: NodeDropTargetsMode;
  target: StDagInsertionSite;
  /** 被移动或新插入的节点 id */
  nodeId: string;
  result: StDagEditResult;
}

export type NodeDropTargetEnabled =
  | boolean
  | import("../types/canvas.ts").NodeDropTarget
  | import("../types/canvas.ts").NodeDropTarget[]
  | ((target: StDagInsertionSite, mode: NodeDropTargetsMode) => boolean);

export interface NodeDropTargetsProps {
  /** 是否启用目标：支持布尔、预设 token（serial/branch）、token 数组或函数；默认 ["serial"] */
  enabled?: NodeDropTargetEnabled;
  /**
   * 外部拖拽（如从画布外拖入新节点）是否激活；
   * 画布内节点拖拽会自动检测，不依赖该 prop。
   */
  active?: boolean;
  /** 外部拖入时根据 payload 创建待插入节点；返回 null 忽略本次 drop */
  createNode?: (
    target: StDagInsertionSite,
    dataTransfer: DataTransfer,
  ) => StDagNode | null | Promise<StDagNode | null>;
  /** 目标标记直径（图坐标像素），默认 24 */
  markerSize?: number;
  /** 强制按该节点显示移动落点（调试用）；真实拖拽进行中时以真实拖拽节点为准 */
  forceMovingNodeId?: string | null;
  /** 自定义 marker 渲染；需将 state.markerProps 透传到根节点 */
  renderMarker?: (target: StDagInsertionSite, state: NodeDropTargetsRenderState) => ReactNode;
  /** 悬停目标变化回调；离开所有目标时传 null */
  onActiveChange?: (target: StDagInsertionSite | null) => void;
  /** 移动或插入事务完成后的回调（包含失败结果） */
  onEdit?: (event: NodeDropTargetsEditEvent) => void;
}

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

/**
 * 内置节点拖拽目标：根据认证布局快照渲染边/节点端口目标并处理 drop。
 *
 * - 画布内拖拽节点时自动显示移动目标，drop 后调用 moveNode* 事务；
 * - 外部拖拽通过 active + createNode 显示插入目标，drop 后调用 insertNode* 事务；
 * - 目标过滤、偏移与 + 内容可少量定制，样式由 --st-drop-target-* 变量驱动。
 */
function enabledTokens(value: NodeDropTargetsProps["enabled"]) {
  if (value === undefined) return { serial: true, branch: false };
  if (value === true) return { serial: true, branch: true };
  if (value === false) return { serial: false, branch: false };
  if (typeof value === "function") return { serial: true, branch: true };
  const list = Array.isArray(value) ? value : [value];
  return {
    serial: list.includes("serial"),
    branch: list.includes("branch-edge") || list.includes("branch-middle"),
  };
}

function matchesEnabled(
  value: NodeDropTargetsProps["enabled"],
  target: StDagInsertionSite,
  mode: NodeDropTargetsMode,
): boolean {
  if (value === undefined) return target.kind !== "branch-slot";
  if (value === true) return true;
  if (value === false) return false;
  if (typeof value === "function") return value(target, mode);
  const list = Array.isArray(value) ? value : [value];
  if (target.kind === "branch-slot") {
    return target.slotRole === "middle"
      ? list.includes("branch-middle")
      : list.includes("branch-edge");
  }
  return list.includes("serial");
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
      const key = site ? getInsertionSiteKey(site) : null;
      if (activeKeyRef.current === key) return;
      activeKeyRef.current = key;
      setActiveKey(key);
      onActiveChangeRef.current?.(site);
    },
    [onActiveChangeRef],
  );

  // 拖拽事件冒泡到 document 时 React 已写入自定义 MIME；直接监听根节点会早于 React 处理器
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
  const options = { markerSize: markerSizeValue, branchSlots: enabledTokens(enabled).branch };

  let rawSites: StDagInsertionSite[] = [];
  if (snapshot && (effectiveMovingNodeId !== null || (active && createNode !== undefined))) {
    rawSites =
      effectiveMovingNodeId !== null
        ? getMoveTargets(snapshot, effectiveMovingNodeId, options)
        : getInsertionSites(snapshot, options);
  }
  const sites = rawSites.filter((site) => matchesEnabled(enabled, site, mode));

  const moveNode = (nodeId: string, target: StDagInsertionSite): Promise<StDagEditResult> => {
    if (target.kind === "edge") return dag.moveNodeToEdge(nodeId, target.edgeId);
    if (target.kind === "node-out") return dag.moveNodeAfterNode(nodeId, target.nodeId);
    if (target.kind === "branch-slot") {
      if (target.anchorNodeId) {
        return dag.moveNodeToParallelAnchor(nodeId, target.anchorNodeId, target.branchIndex);
      }
      return dag.moveNodeToParallelBranch(
        nodeId,
        target.sourceId,
        target.sinkId,
        target.branchIndex,
      );
    }
    return dag.moveNodeBeforeNode(nodeId, target.nodeId);
  };

  const insertNode = (target: StDagInsertionSite, node: StDagNode): Promise<StDagEditResult> => {
    if (target.kind === "edge") return dag.insertNodeOnEdge(target.edgeId, node);
    if (target.kind === "node-out") return dag.insertNodeAfterNode(target.nodeId, node);
    if (target.kind === "branch-slot") {
      if (target.anchorNodeId) {
        return dag.insertNodeParallelToNode(target.anchorNodeId, node, target.branchIndex);
      }
      return dag.insertParallelBranch(target.sourceId, target.sinkId, node, target.branchIndex);
    }
    return dag.insertNodeBeforeNode(target.nodeId, node);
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
    // 同步调用 createNode，确保浏览器 DataTransfer 在事件周期内仍可读取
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
        const key = getInsertionSiteKey(site);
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
            {site.kind === "branch-slot" && (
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
