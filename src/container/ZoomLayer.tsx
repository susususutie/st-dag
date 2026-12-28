import { useEffect, useRef } from "react";
import type { ReactNode } from "react";
import useData from "../hooks/useData.ts";
import useDispatch from "../hooks/useDispatch.ts";

const WHEEL_ZOOM_SPEED = 0.0015;

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

/** 缩放能力层：滚轮缩放事件绑定、minZoom/maxZoom 约束与根 DOM 注册 */
export default function ZoomLayer({ children }: { children?: ReactNode }) {
  const data = useData();
  const dispatch = useDispatch();
  const zoomPaneRef = useRef<HTMLDivElement>(null);
  const { minZoom, maxZoom } = data;
  const { setViewport } = data.capabilities;

  useEffect(() => {
    const element = zoomPaneRef.current;
    if (!element) return;
    const root = element.closest<HTMLDivElement>(".st-dag");
    if (root) dispatch({ type: "setConfig", payload: { domNode: root } });
    return () => {
      if (root) dispatch({ type: "setConfig", payload: { domNode: null } });
    };
  }, [dispatch]);

  useEffect(() => {
    const element = zoomPaneRef.current;
    if (!element) return;

    const handleWheel = (event: WheelEvent) => {
      event.preventDefault();
      const rect = element.getBoundingClientRect();
      const mouseX = event.clientX - rect.left;
      const mouseY = event.clientY - rect.top;
      setViewport((previous) => {
        const nextZoom = clamp(
          previous.zoom * Math.exp(-event.deltaY * WHEEL_ZOOM_SPEED),
          minZoom,
          maxZoom,
        );
        if (nextZoom === previous.zoom) return previous;
        const scale = nextZoom / previous.zoom;
        return {
          zoom: nextZoom,
          x: mouseX - (mouseX - previous.x) * scale,
          y: mouseY - (mouseY - previous.y) * scale,
        };
      });
    };

    element.addEventListener("wheel", handleWheel, { passive: false });
    return () => element.removeEventListener("wheel", handleWheel);
  }, [maxZoom, minZoom, setViewport]);

  return (
    <div ref={zoomPaneRef} className="st__zoom" data-st-zoom-pane="">
      {children}
    </div>
  );
}
