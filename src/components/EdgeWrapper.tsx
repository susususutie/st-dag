import type { StDagEdge } from "../types/st.ts";
import type { XYPosition } from "../types/general.ts";
import { getRoundedPath } from "../utils/paths.ts";

export interface EdgeWrapperProps {
  id: string;
  edge: StDagEdge;
  points: XYPosition[];
  state: string;
}

/** 单条边：可见路径 + 透明加宽命中区。 */
export default function EdgeWrapper({ id, edge, points, state }: EdgeWrapperProps) {
  const path = getRoundedPath(points);
  return (
    <g
      className="st__edge"
      data-edge-id={id}
      data-edge-source={edge.source}
      data-edge-target={edge.target}
      data-edge-state={state}
    >
      <path className="st__edge-path" d={path} />
      <path className="st__edge-interaction" d={path} />
    </g>
  );
}
