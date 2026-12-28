import type { CSSProperties } from "react";
import type {
  DropSiteLineStyle,
  DropSitesOptions,
  DropSitesStyleOptions,
  NodeDropTarget,
  NodeDropTargetEnabled,
  NodeDropTargetMode,
  Site,
} from "../types/canvas.ts";

/** 点位整体默认尺寸（图坐标像素） */
export const DEFAULT_SITE_SIZE = 24;

const cssText = (value: string | undefined): string | undefined =>
  typeof value === "string" && value.trim() ? value : undefined;
const cssPx = (value: number | undefined): string | undefined =>
  typeof value === "number" && Number.isFinite(value) && value >= 0 ? `${value}px` : undefined;

/** 内置点位渲染器 CSS 变量：点位尺寸与内置标记配色 */
export function resolveBuildInSiteRendererVars(
  size: number,
  options?: DropSitesStyleOptions,
): CSSProperties {
  const variables: Record<string, string> = {
    "--st-site-size": `${size}px`,
  };
  const set = (name: string, value: string | undefined) => {
    if (value !== undefined) variables[name] = value;
  };
  const site = options?.site;
  const color = cssText(site?.color);
  set("--st-site-background", cssText(site?.background));
  set("--st-site-color", color);
  set("--st-site-background-active", cssText(site?.active?.background));
  set("--st-site-color-active", cssText(site?.active?.color));
  return variables as CSSProperties;
}

/** 辅助线预览路径 CSS 变量 */
export function resolveSiteLineVars(options?: DropSiteLineStyle): CSSProperties {
  const variables: Record<string, string> = {};
  const set = (name: string, value: string | undefined) => {
    if (value !== undefined) variables[name] = value;
  };
  set("--st-site-line-stroke", cssText(options?.color));
  set("--st-site-line-width", cssPx(options?.width));
  set("--st-site-line-dasharray", cssText(options?.dash));
  set("--st-site-line-stroke-active", cssText(options?.active?.color));
  set("--st-site-line-width-active", cssPx(options?.active?.width));
  set("--st-site-line-dasharray-active", cssText(options?.active?.dash));
  return variables as CSSProperties;
}

/** 把点位 size 配置归一化为合法正数；缺省或非法值回退默认 24 */
export function resolveSiteSize(value: number | undefined): number {
  if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) {
    return DEFAULT_SITE_SIZE;
  }
  return value;
}

const ALL_TARGETS: readonly NodeDropTarget[] = ["serial", "branch-edge", "branch-middle"];

/** 每个内部 scope 归属的公开启用 token；Record 保证新增 scope 必须归类 */
const SCOPE_TARGETS: Record<Site["relation"]["scope"], NodeDropTarget> = {
  edge: "serial",
  port: "serial",
  "branch-inner": "serial",
  start: "branch-edge",
  end: "branch-edge",
  middle: "branch-middle",
};

export interface ResolvedDropTargetEnabled {
  /** 是否需要生成并行分支槽位；函数过滤无法预判，先全量生成再交给函数筛选 */
  branchSlots: boolean;
  matches: (target: Site, mode: NodeDropTargetMode) => boolean;
}

export interface ResolvedDropSites {
  size: number;
  renderSite?: DropSitesOptions["renderSite"];
  options?: DropSitesOptions["options"];
  branchSlots: boolean;
  matches: ResolvedDropTargetEnabled["matches"];
}

/** dropSites 唯一归一化与解析入口：缺省回退默认配置，非法值回退字段默认 */
export function resolveDropSitesOptions(
  dropSites: false | DropSitesOptions | undefined,
): ResolvedDropSites | null {
  if (dropSites === false) return null;
  const resolved = resolveDropTargetEnabled(dropSites?.enabled);
  const options =
    dropSites?.options && typeof dropSites.options === "object" ? dropSites.options : undefined;
  return {
    size: resolveSiteSize(dropSites?.size),
    renderSite: typeof dropSites?.renderSite === "function" ? dropSites.renderSite : undefined,
    options,
    ...resolved,
  };
}

/** 统一解析 enabled：缺省等同 ["serial"]；函数形式保留为逐 Site 精细过滤 */
export function resolveDropTargetEnabled(
  value: NodeDropTargetEnabled | undefined,
): ResolvedDropTargetEnabled {
  if (typeof value === "function") return { branchSlots: true, matches: value };
  let targets: NodeDropTarget[];
  if (value === undefined) targets = ["serial"];
  else if (value === true) targets = [...ALL_TARGETS];
  else if (value === false) targets = [];
  else targets = Array.isArray(value) ? value : [value];
  const enabled = new Set(targets);
  return {
    branchSlots: enabled.has("branch-edge") || enabled.has("branch-middle"),
    matches: (target) => enabled.has(SCOPE_TARGETS[target.relation.scope]),
  };
}
