import { useContext } from "react";
import DataContext from "../contexts/DataContext.ts";
import type { StDagDataContextValue } from "../store/types.ts";

export default function useData(): StDagDataContextValue {
  const value = useContext(DataContext);
  if (!value) {
    throw new Error("useData 必须在 <StDagProvider> 或 <StDag> 内部使用");
  }
  return value;
}
