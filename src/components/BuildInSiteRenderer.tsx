import type { Site } from "../types/canvas.ts";

export interface BuildInSiteRendererProps {
  site: Site;
  active: boolean;
}

/** 内置点位渲染器：默认 24px 的内切圆与圆内十字，样式由 SitesLayer 注入的 CSS 变量驱动 */
export default function BuildInSiteRenderer({ active }: BuildInSiteRendererProps) {
  return (
    <div className="st__site--default" data-active={active ? "true" : "false"}>
      <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
        <circle cx="12" cy="12" r="11.25" />
        <path d="M12 7v10M7 12h10" />
      </svg>
    </div>
  );
}
