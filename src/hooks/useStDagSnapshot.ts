import { useMemo } from "react";
import useData from "./useData.ts";
import type { StDagSnapshot } from "../store/types.ts";

export default function useStDagSnapshot(): StDagSnapshot {
  const data = useData();
  return useMemo(
    () => ({
      nodes: data.positionedNodes,
      edges: data.graph.edges,
      selectedNodeId: data.selectedNodeId,
      layoutStatus: data.layoutStatus,
      nodesInitialized: data.nodesInitialized,
    }),
    [
      data.graph.edges,
      data.layoutStatus,
      data.nodesInitialized,
      data.positionedNodes,
      data.selectedNodeId,
    ],
  );
}
