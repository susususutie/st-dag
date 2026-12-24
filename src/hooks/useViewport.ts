import useStDagSnapshot from "./useStDagSnapshot.ts";
import type { Viewport } from "../types/index.ts";

export default function useViewport(): Viewport {
  return useStDagSnapshot().viewport;
}
