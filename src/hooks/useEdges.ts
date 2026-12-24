import useStDagSnapshot from "./useStDagSnapshot.ts";
import type { Edge } from "../types/index.ts";

export default function useEdges(): Edge[] {
  return useStDagSnapshot().edges;
}
