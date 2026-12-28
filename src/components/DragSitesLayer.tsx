import type { CSSProperties } from "react";
import { useMemo } from "react";
import useData from "../hooks/useData.ts";
import useReactive from "../hooks/useReactive.ts";
import {
  resolveBuildInSiteRendererVars,
  resolveSiteLineVars,
  resolveSiteSize,
} from "../utils/drop-targets.ts";
import { filterSitesByNodeId } from "../utils/insertion-sites.ts";
import BuildInSiteRenderer from "./BuildInSiteRenderer.tsx";

/** 内置节点拖拽的移动点位渲染层：消费 Data 层点位与 Reactive 层拖拽状态 */
export default function DragSitesLayer() {
  const data = useData();
  const reactive = useReactive();
  const { sites, resolvedDropSites: dropSites, capabilities } = data;
  const { isMoving, nodeGhostId, nodeGhostActiveKey: activeKey } = reactive;
  const siteSize = resolveSiteSize(dropSites?.size);
  const filterSites = useMemo(() => {
    if (!isMoving || !nodeGhostId) return [];
    return filterSitesByNodeId(sites, nodeGhostId, capabilities.getGraph());
  }, [capabilities, isMoving, nodeGhostId, sites]);

  if (!dropSites) return null;
  if (filterSites.length === 0) return null;

  const options = dropSites.options;
  const useBuildInSiteRenderer = !dropSites.renderSite;
  const styleVariables: CSSProperties | undefined = useBuildInSiteRenderer
    ? resolveBuildInSiteRendererVars(siteSize, options)
    : undefined;
  const lineStyleVariables = resolveSiteLineVars(options?.line);

  return (
    <div className="st__drag-sites-layer" data-st-drag-sites="" style={styleVariables ?? undefined}>
      <svg className="st__site-line" style={lineStyleVariables}>
        {filterSites.map((site) =>
          site.kind === "branch" && site.previewPath.length > 0 ? (
            <polyline
              data-active={activeKey === site.key ? "true" : "false"}
              points={site.previewPath.map((point) => `${point.x},${point.y}`).join(" ")}
            />
          ) : null,
        )}
      </svg>

      {filterSites.map((site) => {
        const active = activeKey === site.key;
        if (dropSites.renderSite) {
          return (
            <div
              key={site.key}
              className="st__drag-site"
              data-st-drop-target={site.key}
              data-kind={site.kind}
              data-mode="move"
              data-active={active ? "true" : "false"}
              style={
                {
                  left: site.point.x,
                  top: site.point.y,
                  "--st-site-size": `${siteSize}px`,
                } as CSSProperties
              }
            >
              {dropSites.renderSite(site, { active, size: siteSize })}
            </div>
          );
        }
        return <BuildInSiteRenderer key={site.key} site={site} size={siteSize} active={active} />;
      })}
    </div>
  );
}
