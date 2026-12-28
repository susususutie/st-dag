import type { PointerEvent as ReactPointerEvent } from "react";
import EdgeWrapper from "../components/EdgeWrapper.tsx";
import useData from "../hooks/useData.ts";
import useDispatch from "../hooks/useDispatch.ts";
import useReactive from "../hooks/useReactive.ts";
import type { Edge } from "../types/st.ts";
import type { XYPosition } from "../types/general.ts";
import { findEdgeIdAt } from "../utils/edge-hit.ts";
import { orderEdgesForPaint } from "../utils/edge-order.ts";
import { getEdgeId } from "../utils/editing.ts";
import { getRoundedPath } from "../utils/paths.ts";

interface RenderableEdge {
  id: string;
  edge: Edge;
  points: XYPosition[];
}

/** 边渲染器：结构段 + 按绘制顺序排列的每条逻辑边；直接消费 Data/Reactive 层 */
export default function EdgeRenderer() {
  const data = useData();
  const dispatch = useDispatch();
  const { hoveredEdgeId } = useReactive();
  const layout = data.certifiedLayout;

  if (!data.validation.ok || !layout) return null;

  const renderable = data.graph.edges.flatMap((edge): RenderableEdge[] => {
    const id = getEdgeId(edge);
    const points = layout.routes.get(id);
    return points && points.length >= 2 ? [{ id, edge, points }] : [];
  });
  const ordered = orderEdgesForPaint(renderable, hoveredEdgeId);

  const handlePointerOver = (event: ReactPointerEvent<SVGSVGElement>) => {
    dispatch({ type: "setReactive", payload: { hoveredEdgeId: findEdgeIdAt(event.target) } });
  };

  const handlePointerOut = (event: ReactPointerEvent<SVGSVGElement>) => {
    dispatch({
      type: "setReactive",
      payload: { hoveredEdgeId: findEdgeIdAt(event.relatedTarget) },
    });
  };

  return (
    <svg
      className="st__edges"
      aria-hidden="true"
      onPointerOver={handlePointerOver}
      onPointerOut={handlePointerOut}
    >
      {layout.structuralRoutes?.map((points, index) => (
        <path key={`structural-${index}`} className="st__edge-path" d={getRoundedPath(points)} />
      ))}
      {ordered.map(({ id, edge, points }) => (
        <EdgeWrapper
          key={id}
          id={id}
          edge={edge}
          points={points}
          state={data.edgeStates?.[id] ?? "default"}
        />
      ))}
    </svg>
  );
}
