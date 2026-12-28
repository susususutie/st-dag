import useReactive from "./useReactive.ts";
import type { Viewport } from "../types/index.ts";

export default function useViewport(): Viewport {
  return useReactive().viewport;
}
