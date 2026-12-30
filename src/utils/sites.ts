import type { CSSProperties } from "react";
import type {
  BuildInSiteRendererStyle,
  DropSiteLineStyle,
  PresetFilter,
  ResolvedSites,
  Site,
  SitesFilter,
  SitesFilterContext,
  SitesOptions,
  StDagProps,
} from "../types/canvas.ts";
import type { Graph } from "../types/st.ts";
import { filterSitesByNodeId } from "./insertion-sites.ts";

/** 内置点位标记默认尺寸（图坐标像素） */
export const DEFAULT_SITE_SIZE = 24;

const cssText = (value: string | undefined): string | undefined =>
  typeof value === "string" && value.trim() ? value : undefined;
const cssPx = (value: number | undefined): string | undefined =>
  typeof value === "number" && Number.isFinite(value) && value >= 0 ? `${value}px` : undefined;

/** 内置点位渲染器 CSS 变量：点位尺寸与内置标记配色 */
export function resolveBuildInSiteRendererVars(site?: BuildInSiteRendererStyle): CSSProperties {
  const variables: Record<string, string> = {
    "--st-site-size": `${DEFAULT_SITE_SIZE}px`,
  };
  const set = (name: string, value: string | undefined) => {
    if (value !== undefined) variables[name] = value;
  };
  const color = cssText(site?.color);
  set("--st-site-background", cssText(site?.background));
  set("--st-site-color", color);
  set("--st-site-background-active", cssText(site?.active?.background));
  set("--st-site-color-active", cssText(site?.active?.color));
  return variables as CSSProperties;
}

/** 辅助线预览路径 CSS 变量 */
export function resolveSiteLineVars(line?: DropSiteLineStyle): CSSProperties {
  const variables: Record<string, string> = {};
  const set = (name: string, value: string | undefined) => {
    if (value !== undefined) variables[name] = value;
  };
  set("--st-site-line-stroke", cssText(line?.color));
  set("--st-site-line-width", cssPx(line?.width));
  set("--st-site-line-dasharray", cssText(line?.dash));
  set("--st-site-line-stroke-active", cssText(line?.active?.color));
  set("--st-site-line-width-active", cssPx(line?.active?.width));
  set("--st-site-line-dasharray-active", cssText(line?.active?.dash));
  return variables as CSSProperties;
}

const ALL_PRESETS: readonly PresetFilter[] = ["serial", "branch-edge", "branch-middle"];

/** 每个内部 scope 归属的公开 preset；Record 保证新增 scope 必须归类 */
const SCOPE_PRESETS: Record<Site["relation"]["scope"], PresetFilter> = {
  edge: "serial",
  port: "serial",
  "branch-inner": "serial",
  start: "branch-edge",
  end: "branch-edge",
  middle: "branch-middle",
};

export function createSitesFilterContext(graph: Graph): SitesFilterContext {
  return {
    graph,
    helper: {
      filterSitesByNodeId: (sites, nodeId) => filterSitesByNodeId(sites, nodeId, graph),
    },
  };
}

interface ResolvedSitesFilter {
  branchSlots: boolean;
  matches: (site: Site, context: SitesFilterContext) => boolean;
}

function resolveSitesFilter(
  filter: SitesFilter | undefined,
  movableEnabled: boolean,
): ResolvedSitesFilter {
  if (typeof filter === "function") {
    return { branchSlots: true, matches: (site, context) => filter(site, context) };
  }
  let presets: PresetFilter[];
  if (filter === undefined) {
    presets = movableEnabled ? ["serial"] : [...ALL_PRESETS];
  } else {
    presets = Array.isArray(filter) ? filter : [filter];
  }
  const enabled = new Set(presets);
  return {
    branchSlots: enabled.has("branch-edge") || enabled.has("branch-middle") || filter === undefined,
    matches: (site) => enabled.has(SCOPE_PRESETS[site.relation.scope]),
  };
}

/** sites 唯一归一化与解析入口：仅在 movable 开启时补 enable/filter 默认值 */
export function resolveSitesOptions(
  sites: false | SitesOptions | undefined,
  movable: StDagProps["movable"],
): ResolvedSites | null {
  if (sites === false) return null;
  const movableEnabled = Boolean(movable);
  if (sites === undefined && !movableEnabled) return null;
  const options = sites ?? {};
  const enable = options.enable ?? (movableEnabled ? "node-move" : false);
  const rawFilter = options.filter ?? (movableEnabled ? ["serial"] : undefined);
  const resolvedFilter = resolveSitesFilter(rawFilter, movableEnabled);
  return {
    enable,
    branchSlots: resolvedFilter.branchSlots,
    matches: resolvedFilter.matches,
    renderSite: typeof options.renderSite === "function" ? options.renderSite : undefined,
    site: options.site && typeof options.site === "object" ? options.site : undefined,
    line: options.line && typeof options.line === "object" ? options.line : undefined,
    onSiteClick: typeof options.onSiteClick === "function" ? options.onSiteClick : undefined,
  };
}

/** 按当前配置与拖拽状态得到实际渲染的点位集合 */
export function getRenderedSites(
  sites: Site[],
  config: ResolvedSites | null,
  graph: Graph,
  state: { isMoving: boolean; nodeGhostId: string | null },
): Site[] {
  if (!config || config.enable === false) return [];
  const isNodeMove = config.enable === "node-move";
  if (isNodeMove && (!state.isMoving || !state.nodeGhostId)) return [];
  const context = createSitesFilterContext(graph);
  const filtered = sites.filter((site) => config.matches(site, context));
  if (isNodeMove && state.nodeGhostId) {
    return filterSitesByNodeId(filtered, state.nodeGhostId, graph);
  }
  return filtered;
}
