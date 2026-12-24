import useNodes from "./useNodes.ts";
import type { PositionedNode } from "../types/index.ts";

export default function useSelection(): PositionedNode | null {
  return useNodes().find((node) => node.selected) ?? null;
}
