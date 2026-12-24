import useStDagSnapshot from "./useStDagSnapshot.ts";
import type { LayoutStatus } from "../types/index.ts";

export default function useLayoutStatus(): LayoutStatus | null {
  return useStDagSnapshot().layoutStatus;
}
