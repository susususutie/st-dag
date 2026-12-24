import type {
  CSSProperties,
  DragEvent as ReactDragEvent,
  PointerEvent as ReactPointerEvent,
  ReactNode,
} from "react";
import ViewportPortal from "../components/ViewportPortal.tsx";
import type {
  NodeDropTargetsMarkerProps,
  NodeDropTargetsMode,
  NodeDropTargetsRenderState,
  StDagSite,
} from "../types/canvas.ts";

export type DropTargetRenderMarker = (
  target: StDagSite,
  state: NodeDropTargetsRenderState,
) => ReactNode;

export interface DropTargetsLayerProps {
  sites: StDagSite[];
  mode: NodeDropTargetsMode;
  activeKey: string | null;
  markerSize?: number;
  renderMarker?: DropTargetRenderMarker;
  onDragOverSite?: (event: ReactDragEvent<HTMLDivElement>, site: StDagSite) => void;
  onDragLeaveSite?: (event: ReactDragEvent<HTMLDivElement>, site: StDagSite) => void;
  onDropSite?: (event: ReactDragEvent<HTMLDivElement>, site: StDagSite) => void;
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

export function resolveMarkerSize(value: number | undefined): number | undefined {
  if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) return undefined;
  return value;
}

/** 落点标记的共用渲染层：移动目标与外部拖入新增共用同一组件与样式 */
export default function DropTargetsLayer({
  sites,
  mode,
  activeKey,
  markerSize,
  renderMarker,
  onDragOverSite,
  onDragLeaveSite,
  onDropSite,
}: DropTargetsLayerProps) {
  const markerSizeValue = resolveMarkerSize(markerSize);
  return (
    <ViewportPortal>
      {sites.map((site) => {
        const key = site.key;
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
          onPointerDown: (event: ReactPointerEvent<HTMLDivElement>) => event.stopPropagation(),
          onClick: (event) => event.stopPropagation(),
          onDragOver: (event: ReactDragEvent<HTMLDivElement>) => onDragOverSite?.(event, site),
          onDragLeave: (event: ReactDragEvent<HTMLDivElement>) => {
            if (
              event.relatedTarget instanceof Node &&
              event.currentTarget.contains(event.relatedTarget)
            ) {
              return;
            }
            onDragLeaveSite?.(event, site);
          },
          onDrop: (event: ReactDragEvent<HTMLDivElement>) => onDropSite?.(event, site),
        };
        return (
          <div key={key} style={mode === "move" ? { pointerEvents: "none" } : undefined}>
            {site.kind === "branch" && (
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
