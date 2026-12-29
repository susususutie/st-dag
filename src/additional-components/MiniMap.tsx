import type {
  CSSProperties,
  MouseEvent as ReactMouseEvent,
  PointerEvent as ReactPointerEvent,
  WheelEvent as ReactWheelEvent,
} from "react";
import { useEffect, useRef } from "react";
import { useStDagCapabilities } from "../contexts/StDagContext.tsx";
import useViewport from "../hooks/useViewport.ts";
import type { LayoutSnapshot, PanelPosition } from "../types/canvas.ts";
import { DEFAULT_PANEL_OFFSET, resolvePanelOffsetStyle } from "../utils/panel-offset.ts";

export interface MiniMapProps {
  /** 画布内停靠位置，默认 "bottom-right" */
  position?: PanelPosition;
  /** 相对停靠边（左/右）的距离 px，正数远离停靠边，默认 16；position="none" 忽略 */
  offsetX?: number;
  /** 相对停靠边（上/下）的距离 px，正数远离停靠边，默认 16；position="none" 忽略 */
  offsetY?: number;
  /** 小地图宽度，默认 180 */
  width?: number;
  /** 小地图高度，默认 120 */
  height?: number;
  /** 内容区域内边距，默认 8 */
  padding?: number;
  /** 是否可拖拽/点击平移视口，默认 false */
  pannable?: boolean;
  /** 是否可滚轮缩放视口，默认 false */
  zoomable?: boolean;
  /** 内容超出视口时才显示，默认 false */
  autoShow?: boolean;
  /** 图坐标到缩略图像素的最大缩放比例；不传不限制，非正数/非法值忽略 */
  maxScale?: number;
  /** 视口框边框色，默认 #2563eb */
  viewportBorderColor?: string;
  /** 视口框背景色，默认 rgb(37 99 235 / 12%) */
  viewportBackgroundColor?: string;
}

const VIEWPORT_BORDER_COLOR = "#2563eb";
const VIEWPORT_BACKGROUND_COLOR = "rgb(37 99 235 / 12%)";

interface MiniMapRect {
  id: string;
  left: number;
  top: number;
  width: number;
  height: number;
}

interface MiniMapModel {
  scale: number;
  offsetX: number;
  offsetY: number;
  minX: number;
  minY: number;
  contentWidth: number;
  contentHeight: number;
  rects: MiniMapRect[];
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function buildMiniMapModel(
  snapshot: LayoutSnapshot,
  innerWidth: number,
  innerHeight: number,
  maxScale: number,
): MiniMapModel | null {
  if (innerWidth <= 0 || innerHeight <= 0) return null;

  const boxes: MiniMapRect[] = [];
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  for (const node of snapshot.graph.nodes) {
    const position = snapshot.positions.get(node.id);
    const dimensions = snapshot.dimensions.get(node.id);
    if (!position || !dimensions || dimensions.width <= 0 || dimensions.height <= 0) continue;

    boxes.push({
      id: node.id,
      left: position.x,
      top: position.y,
      width: dimensions.width,
      height: dimensions.height,
    });
    minX = Math.min(minX, position.x);
    minY = Math.min(minY, position.y);
    maxX = Math.max(maxX, position.x + dimensions.width);
    maxY = Math.max(maxY, position.y + dimensions.height);
  }

  if (boxes.length === 0) return null;

  const contentWidth = Math.max(1, maxX - minX);
  const contentHeight = Math.max(1, maxY - minY);
  const fitScale = Math.min(innerWidth / contentWidth, innerHeight / contentHeight);
  const scale = Math.min(fitScale, maxScale);
  const offsetX = (innerWidth - contentWidth * scale) / 2;
  const offsetY = (innerHeight - contentHeight * scale) / 2;

  return {
    scale,
    offsetX,
    offsetY,
    minX,
    minY,
    contentWidth,
    contentHeight,
    rects: boxes.map((box) => ({
      id: box.id,
      left: (box.left - minX) * scale + offsetX,
      top: (box.top - minY) * scale + offsetY,
      width: box.width * scale,
      height: box.height * scale,
    })),
  };
}

/** 缩略图：绘制认证布局的节点与当前视口矩形，点击/拖拽可平移视口 */
export default function MiniMap({
  position = "bottom-right",
  offsetX = DEFAULT_PANEL_OFFSET,
  offsetY = DEFAULT_PANEL_OFFSET,
  width = 180,
  height = 120,
  padding = 8,
  pannable = false,
  zoomable = false,
  autoShow = false,
  maxScale,
  viewportBorderColor = VIEWPORT_BORDER_COLOR,
  viewportBackgroundColor = VIEWPORT_BACKGROUND_COLOR,
}: MiniMapProps) {
  const viewport = useViewport();
  const { canvasSize, minZoom, maxZoom, getLayoutSnapshot, getViewport, setViewport } =
    useStDagCapabilities();
  const safePadding = Math.max(0, padding);
  const panelOffsetStyle = resolvePanelOffsetStyle(position, offsetX, offsetY);
  const innerWidth = Math.max(0, width - safePadding * 2);
  const innerHeight = Math.max(0, height - safePadding * 2);
  const safeMaxScale =
    maxScale !== undefined && Number.isFinite(maxScale) && maxScale > 0 ? maxScale : Infinity;
  const snapshot = getLayoutSnapshot();
  const model = snapshot
    ? buildMiniMapModel(snapshot, innerWidth, innerHeight, safeMaxScale)
    : null;
  const zoom = viewport.zoom > 0 ? viewport.zoom : 1;

  const isDraggingRef = useRef(false);
  const dragLastRef = useRef({ x: 0, y: 0 });
  const rafRef = useRef(0);
  const pendingPanRef = useRef<{ dx: number; dy: number } | null>(null);

  useEffect(() => {
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  const visibleLeft = -viewport.x / zoom;
  const visibleTop = -viewport.y / zoom;
  const fullyVisible =
    !!model &&
    canvasSize.width > 0 &&
    canvasSize.height > 0 &&
    model.minX >= visibleLeft &&
    model.minY >= visibleTop &&
    model.minX + model.contentWidth <= visibleLeft + canvasSize.width / zoom &&
    model.minY + model.contentHeight <= visibleTop + canvasSize.height / zoom;
  if (autoShow && fullyVisible) return null;

  // 视口框始终按比例渲染，越界部分由整个小地图外框统一裁剪
  const viewportStyle: CSSProperties | null = model
    ? {
        left: (-viewport.x / zoom - model.minX) * model.scale + model.offsetX,
        top: (-viewport.y / zoom - model.minY) * model.scale + model.offsetY,
        width: Math.max(1, (canvasSize.width / zoom) * model.scale),
        height: Math.max(1, (canvasSize.height / zoom) * model.scale),
        pointerEvents: pannable ? "auto" : "none",
        cursor: pannable ? "move" : "default",
      }
    : null;

  const centerOnScenePoint = (clientX: number, clientY: number, rect: DOMRect) => {
    if (!model || canvasSize.width <= 0 || canvasSize.height <= 0) return;
    const x = clamp(clientX - rect.left, 0, rect.width);
    const y = clamp(clientY - rect.top, 0, rect.height);
    const graphX = model.minX + (x - model.offsetX) / model.scale;
    const graphY = model.minY + (y - model.offsetY) / model.scale;
    setViewport({
      zoom,
      x: canvasSize.width / 2 - graphX * zoom,
      y: canvasSize.height / 2 - graphY * zoom,
    });
  };

  const handleClick = (event: ReactMouseEvent<HTMLDivElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    centerOnScenePoint(event.clientX, event.clientY, rect);
  };

  const flushPan = () => {
    rafRef.current = 0;
    const pending = pendingPanRef.current;
    pendingPanRef.current = null;
    if (!pending) return;
    const current = getViewport();
    setViewport({ ...current, x: current.x + pending.dx, y: current.y + pending.dy });
  };

  const handlePointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!pannable || !model) return;
    isDraggingRef.current = true;
    dragLastRef.current = { x: event.clientX, y: event.clientY };
    event.currentTarget.setPointerCapture(event.pointerId);
    event.stopPropagation();
    event.preventDefault();
  };

  const handlePointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!pannable || !isDraggingRef.current || !model) return;
    const dx = event.clientX - dragLastRef.current.x;
    const dy = event.clientY - dragLastRef.current.y;
    if (dx === 0 && dy === 0) return;
    dragLastRef.current = { x: event.clientX, y: event.clientY };

    const canvasDx = -(dx / model.scale) * zoom;
    const canvasDy = -(dy / model.scale) * zoom;
    const previous = pendingPanRef.current;
    pendingPanRef.current = {
      dx: (previous?.dx ?? 0) + canvasDx,
      dy: (previous?.dy ?? 0) + canvasDy,
    };
    if (!rafRef.current) rafRef.current = requestAnimationFrame(flushPan);
  };

  const handlePointerUp = (event: ReactPointerEvent<HTMLDivElement>) => {
    isDraggingRef.current = false;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  };

  const handleWheel = (event: ReactWheelEvent<HTMLDivElement>) => {
    if (!zoomable || canvasSize.width <= 0 || canvasSize.height <= 0) return;
    event.stopPropagation();
    const delta = event.deltaY > 0 ? -0.1 : 0.1;
    const nextZoom = clamp(zoom * (1 + delta), minZoom, maxZoom);
    if (nextZoom === zoom) return;
    const centerX = canvasSize.width / 2;
    const centerY = canvasSize.height / 2;
    const scale = nextZoom / zoom;
    setViewport({
      zoom: nextZoom,
      x: centerX - (centerX - viewport.x) * scale,
      y: centerY - (centerY - viewport.y) * scale,
    });
  };

  const rootStyle: CSSProperties & Record<`--${string}`, string> = {
    "--st-minimap-viewport-stroke": viewportBorderColor,
    "--st-minimap-viewport-fill": viewportBackgroundColor,
    width,
    height,
    cursor: pannable ? "move" : "crosshair",
    ...panelOffsetStyle,
  };

  return (
    <div
      className="st__minimap"
      data-position={position}
      data-testid="st-minimap"
      style={rootStyle}
      onPointerDown={(event) => event.stopPropagation()}
      onClick={(event) => event.stopPropagation()}
      onWheel={handleWheel}
    >
      {model && viewportStyle ? (
        <div
          className="st__minimap-scene"
          style={{
            top: safePadding,
            left: safePadding,
            width: innerWidth,
            height: innerHeight,
          }}
          onClick={handleClick}
        >
          {model.rects.map((rect) => (
            <div
              key={rect.id}
              className="st__minimap-node"
              data-minimap-node-id={rect.id}
              style={{
                left: rect.left,
                top: rect.top,
                width: rect.width,
                height: rect.height,
              }}
            />
          ))}
          <div
            className="st__minimap-viewport"
            data-testid="st-minimap-viewport"
            style={viewportStyle}
            onClick={(event) => event.stopPropagation()}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            onLostPointerCapture={() => {
              isDraggingRef.current = false;
            }}
          />
        </div>
      ) : (
        <div className="st__minimap-empty" data-testid="st-minimap-empty">
          暂无布局
        </div>
      )}
    </div>
  );
}
