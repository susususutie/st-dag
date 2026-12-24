import type { NodeDropTargetEnabled, NodeDropTargetsMode, Site } from "../types/canvas.ts";

/** 把启用配置折算成主轴/交叉轴落点范围；默认只启用主轴串行落点 */
export function dropTargetEnabledTokens(value: NodeDropTargetEnabled | undefined) {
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

export function matchesDropTargetEnabled(
  value: NodeDropTargetEnabled | undefined,
  target: Site,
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
  if (target.relation.scope === "middle") return list.includes("branch-middle");
  return list.includes("branch-edge");
}

export function filterDropTargetSites(
  sites: Site[],
  enabled: NodeDropTargetEnabled | undefined,
  mode: NodeDropTargetsMode,
): Site[] {
  return sites.filter((site) => matchesDropTargetEnabled(enabled, site, mode));
}
