import { useMemo } from "react";
import { useStDagContext } from "../contexts/StDagContext.tsx";
import type { StDagSite } from "../types/canvas.ts";
import type { NodeDropTargetEnabled } from "../types/canvas.ts";
import { filterDropTargetSites, dropTargetEnabledTokens } from "../utils/drop-targets.ts";
import { getInsertionSites } from "../utils/insertion-sites.ts";
import useStDagSnapshot from "./useStDagSnapshot.ts";

export interface UseInsertionTargetsOptions {
  markerSize?: number;
  enabled?: NodeDropTargetEnabled;
}

/**
 * 外部拖入新增的候选落点：由业务传入激活状态，按当前认证布局快照计算。
 * 与内置移动落点共用 getInsertionSites / getMoveSites 同一套落点源。
 */
export default function useInsertionTargets(
  active: boolean,
  options: UseInsertionTargetsOptions = {},
): StDagSite[] {
  const { getLayoutSnapshot } = useStDagContext();
  const { enabled, markerSize } = options;
  const storeSnapshot = useStDagSnapshot();
  const layoutStatus = storeSnapshot.layoutStatus;
  const storeNodes = storeSnapshot.nodes;

  return useMemo(() => {
    if (!active || !layoutStatus?.certified || storeNodes.length === 0) return [];
    const snapshot = getLayoutSnapshot();
    if (!snapshot) return [];
    const raw = getInsertionSites(snapshot, {
      markerSize,
      branchSlots: dropTargetEnabledTokens(enabled).cross,
    });
    return filterDropTargetSites(raw, enabled, "insert");
  }, [active, enabled, getLayoutSnapshot, layoutStatus, markerSize, storeNodes]);
}
