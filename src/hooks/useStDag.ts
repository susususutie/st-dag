import useData from "./useData.ts";
import type { StDagHandle } from "../types/index.ts";

export default function useStDag(): StDagHandle {
  return useData().handle;
}
