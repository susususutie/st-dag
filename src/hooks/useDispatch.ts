import { useContext } from "react";
import type { Dispatch } from "react";
import DispatchContext from "../contexts/DispatchContext.ts";
import type { StDagAction } from "../store/types.ts";

export default function useDispatch(): Dispatch<StDagAction> {
  const value = useContext(DispatchContext);
  if (!value) {
    throw new Error("useDispatch 必须在 <StDagProvider> 或 <StDag> 内部使用");
  }
  return value;
}
