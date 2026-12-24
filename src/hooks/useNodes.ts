import useStDagSnapshot from "./useStDagSnapshot.ts";
import type { PositionedNode } from "../types/index.ts";

export default function useNodes(): PositionedNode[] {
  return useStDagSnapshot().nodes;
}
