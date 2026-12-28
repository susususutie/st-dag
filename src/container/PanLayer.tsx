import { useCallback, useRef } from "react";
import type { PointerEvent as ReactPointerEvent, ReactNode } from "react";
import useData from "../hooks/useData.ts";
import useDispatch from "../hooks/useDispatch.ts";

interface PanState {
  pointerId: number;
  startX: number;
  startY: number;
  originX: number;
  originY: number;
}

/** 平移能力层：空白区域拖拽平移与点击清除选中 */
export default function PanLayer({ children }: { children?: ReactNode }) {
  const data = useData();
  const dispatch = useDispatch();
  const { getViewport, setViewport } = data.capabilities;
  const panStateRef = useRef<PanState | null>(null);

  const handlePointerDown = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      if (event.button !== 0) return;
      if ((event.target as Element).closest("[data-st-node]")) return;

      const viewport = getViewport();
      panStateRef.current = {
        pointerId: event.pointerId,
        startX: event.clientX,
        startY: event.clientY,
        originX: viewport.x,
        originY: viewport.y,
      };
      dispatch({ type: "setReactive", payload: { isPanning: true } });
      if (typeof event.currentTarget.setPointerCapture === "function") {
        event.currentTarget.setPointerCapture(event.pointerId);
      }
    },
    [dispatch, getViewport],
  );

  const handlePointerMove = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      const pan = panStateRef.current;
      if (!pan || pan.pointerId !== event.pointerId) return;
      setViewport((previous) => ({
        ...previous,
        x: pan.originX + event.clientX - pan.startX,
        y: pan.originY + event.clientY - pan.startY,
      }));
    },
    [setViewport],
  );

  const handlePointerEnd = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      const pan = panStateRef.current;
      if (!pan || pan.pointerId !== event.pointerId) return;
      panStateRef.current = null;
      dispatch({ type: "setReactive", payload: { isPanning: false } });
      if (
        typeof event.currentTarget.hasPointerCapture === "function" &&
        event.currentTarget.hasPointerCapture(event.pointerId)
      ) {
        event.currentTarget.releasePointerCapture(event.pointerId);
      }
    },
    [dispatch],
  );

  return (
    <div
      className="st__pane"
      data-st-pane=""
      onClick={data.clearSelection}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerEnd}
      onPointerCancel={handlePointerEnd}
    >
      {children}
    </div>
  );
}
