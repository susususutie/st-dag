import type { CSSProperties } from "react";
import type { Site } from "../types/canvas.ts";

export interface BuildInSiteRendererProps {
  site: Site;
  size: number;
  active: boolean;
}

/** 内置点位渲染器：--st-site-size 尺寸的内切圆与圆内十字，样式由 DragSitesLayer 注入的 CSS 变量驱动 */
export default function BuildInSiteRenderer({ site, active }: BuildInSiteRendererProps) {
  const key = site.key;
  return (
    <div
      className="st__site--default"
      data-testid="st-drop-target"
      data-st-drop-target={key}
      data-st-drag-site={key}
      data-kind={site.kind}
      data-mode="move"
      data-active={active ? "true" : "false"}
      style={{ left: site.point.x, top: site.point.y } as CSSProperties}
    >
      <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
        <circle cx="12" cy="12" r="11.25" />
        <path d="M12 7v10M7 12h10" />
      </svg>
    </div>
  );
}
