import type { CSSProperties, MouseEvent, PointerEvent } from "react";
import { useMemo } from "react";
import useData from "../hooks/useData.ts";
import useReactive from "../hooks/useReactive.ts";
import {
  getRenderedSites,
  resolveBuildInSiteRendererVars,
  resolveSiteLineVars,
} from "../utils/sites.ts";
import BuildInSiteRenderer from "./BuildInSiteRenderer.tsx";

/** 唯一内置点位层：按 sites 配置决定启用、过滤与渲染；节点移动复用 node-move 预设 */
export default function SitesLayer() {
  const data = useData();
  const reactive = useReactive();
  const { sites, resolvedSites, capabilities } = data;
  const { isMoving, nodeGhostId, nodeGhostActiveKey } = reactive;
  const graph = capabilities.getGraph();

  const renderedSites = useMemo(
    () => getRenderedSites(sites, resolvedSites, graph, { isMoving, nodeGhostId }),
    [graph, isMoving, nodeGhostId, resolvedSites, sites],
  );

  if (!resolvedSites || renderedSites.length === 0) return null;

  const mode = isMoving && nodeGhostId ? "move" : "insert";
  const activeKey = mode === "move" ? nodeGhostActiveKey : null;
  const useBuildIn = !resolvedSites.renderSite;
  const styleVariables = useBuildIn
    ? resolveBuildInSiteRendererVars(resolvedSites.site)
    : undefined;
  const lineStyleVariables = resolveSiteLineVars(resolvedSites.line);

  const handleSiteClick = (event: MouseEvent<HTMLDivElement>, siteKey: string) => {
    event.stopPropagation();
    if (mode !== "insert") return;
    const site = renderedSites.find((item) => item.key === siteKey);
    if (site) resolvedSites.onSiteClick?.(site);
  };
  const handlePointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (mode === "insert") event.stopPropagation();
  };

  return (
    <div
      className="st__sites-layer"
      data-st-sites=""
      data-mode={mode}
      style={styleVariables ?? undefined}
    >
      <svg className="st__site-line" style={lineStyleVariables}>
        {renderedSites.map((site) =>
          site.kind === "branch" && site.previewPath.length > 0 ? (
            <polyline
              key={site.key}
              data-active={activeKey === site.key ? "true" : "false"}
              points={site.previewPath.map((point) => `${point.x},${point.y}`).join(" ")}
            />
          ) : null,
        )}
      </svg>

      {renderedSites.map((site) => {
        const active = activeKey === site.key;
        return (
          <div
            key={site.key}
            className="st__site"
            data-st-drop-target={site.key}
            data-st-site={site.key}
            data-kind={site.kind}
            data-mode={mode}
            data-active={active ? "true" : "false"}
            style={{ left: site.point.x, top: site.point.y } as CSSProperties}
            onClick={(event) => handleSiteClick(event, site.key)}
            onPointerDown={handlePointerDown}
          >
            {resolvedSites.renderSite ? (
              resolvedSites.renderSite(site, { active })
            ) : (
              <BuildInSiteRenderer site={site} active={active} />
            )}
          </div>
        );
      })}
    </div>
  );
}
