import { useContext } from "react";
import ReactiveContext from "../contexts/ReactiveContext.ts";
import type { StDagReactive } from "../store/types.ts";

export default function useReactive(): StDagReactive {
  const value = useContext(ReactiveContext);
  if (!value) {
    throw new Error("useReactive 必须在 <StDagProvider> 或 <StDag> 内部使用");
  }
  return value;
}
