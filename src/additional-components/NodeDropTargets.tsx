import type { DragEvent as ReactDragEvent } from "react";
import { useCallback, useMemo, useRef, useState } from "react";
import useLatestRef from "../hooks/useLatestRef.ts";
import type {
  NodeDropTargetEnabled,
  NodeDropTargetsMarkerProps,
  NodeDropTargetsMode,
  NodeDropTargetsRenderState,
  StDagSite,
} from "../types/canvas.ts";
import { filterDropTargetSites } from "../utils/drop-targets.ts";
import DropTargetsLayer from "./DropTargetsLayer.tsx";
import type { DropTargetRenderMarker } from "./DropTargetsLayer.tsx";

export type {
  NodeDropTargetEnabled,
  NodeDropTargetsMarkerProps,
  NodeDropTargetsMode,
  NodeDropTargetsRenderState,
};

export interface NodeDropTargetsProps {
  /** 落点列表，来自 getInsertionSites / useInsertionTargets */
  sites: StDagSite[];
  /** 落点用途；外部拖入新增固定为 insert（默认） */
  mode?: NodeDropTargetsMode;
  /** 受控高亮落点 key；未传入时由拖拽事件自动维护悬停高亮 */
  activeKey?: string | null;
  /** 按落点种类过滤；默认仅显示主轴落点 */
  enabled?: NodeDropTargetEnabled;
  markerSize?: number;
  renderMarker?: DropTargetRenderMarker;
  onSiteDragOver?: (event: ReactDragEvent<HTMLDivElement>, site: StDagSite) => void;
  onSiteDragLeave?: (event: ReactDragEvent<HTMLDivElement>, site: StDagSite) => void;
  onSiteDrop?: (event: ReactDragEvent<HTMLDivElement>, site: StDagSite) => void;
  onActiveChange?: (target: StDagSite | null) => void;
}

/**
 * 外部拖入新增的落点显示组件。
 *
 * 只负责渲染落点、维护悬停高亮并转发拖拽事件；拖拽源、激活状态、DataTransfer
 * 解析、节点创建与插入事务均由业务代码通过 useInsertionTargets / useStDag 编排。
 */
export default function NodeDropTargets({
  sites,
  mode = "insert",
  activeKey,
  enabled,
  markerSize,
  renderMarker,
  onSiteDragOver,
  onSiteDragLeave,
  onSiteDrop,
  onActiveChange,
}: NodeDropTargetsProps) {
  const [hoverKey, setHoverKey] = useState<string | null>(null);
  const hoverKeyRef = useRef<string | null>(null);
  const onActiveChangeRef = useLatestRef(onActiveChange);
  const onSiteDragOverRef = useLatestRef(onSiteDragOver);
  const onSiteDragLeaveRef = useLatestRef(onSiteDragLeave);
  const onSiteDropRef = useLatestRef(onSiteDrop);

  const visibleSites = useMemo(
    () => filterDropTargetSites(sites, enabled, mode),
    [enabled, mode, sites],
  );
  const visibleSitesRef = useLatestRef(visibleSites);

  const updateHover = useCallback(
    (key: string | null) => {
      if (hoverKeyRef.current === key) return;
      hoverKeyRef.current = key;
      setHoverKey(key);
      const site = key ? (visibleSitesRef.current.find((item) => item.key === key) ?? null) : null;
      onActiveChangeRef.current?.(site);
    },
    [onActiveChangeRef, visibleSitesRef],
  );

  const handleDragOver = useCallback(
    (event: ReactDragEvent<HTMLDivElement>, site: StDagSite) => {
      if (!onSiteDropRef.current) return;
      event.preventDefault();
      event.stopPropagation();
      if (event.dataTransfer) event.dataTransfer.dropEffect = "copy";
      updateHover(site.key);
      onSiteDragOverRef.current?.(event, site);
    },
    [onSiteDragOverRef, onSiteDropRef, updateHover],
  );

  const handleDragLeave = useCallback(
    (event: ReactDragEvent<HTMLDivElement>, site: StDagSite) => {
      if (hoverKeyRef.current === site.key) updateHover(null);
      onSiteDragLeaveRef.current?.(event, site);
    },
    [onSiteDragLeaveRef, updateHover],
  );

  const handleDrop = useCallback(
    (event: ReactDragEvent<HTMLDivElement>, site: StDagSite) => {
      if (!onSiteDropRef.current) return;
      event.preventDefault();
      event.stopPropagation();
      updateHover(null);
      onSiteDropRef.current(event, site);
    },
    [onSiteDropRef, updateHover],
  );

  const resolvedActiveKey = activeKey !== undefined ? activeKey : hoverKey;
  return (
    <DropTargetsLayer
      sites={visibleSites}
      mode={mode}
      activeKey={resolvedActiveKey}
      markerSize={markerSize}
      renderMarker={renderMarker}
      onDragOverSite={handleDragOver}
      onDragLeaveSite={handleDragLeave}
      onDropSite={handleDrop}
    />
  );
}
