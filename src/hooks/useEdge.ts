import useEdges from "./useEdges.ts";
import type { Edge } from "../types/index.ts";

export default function useEdge(id: string): Edge | undefined {
  return useEdges().find((edge) => (edge.id ?? `${edge.source}->${edge.target}`) === id);
}
