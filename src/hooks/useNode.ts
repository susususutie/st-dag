import useNodes from "./useNodes.ts";
import type { PositionedNode } from "../types/index.ts";

export default function useNode(id: string): PositionedNode | undefined {
  return useNodes().find((node) => node.id === id);
}
