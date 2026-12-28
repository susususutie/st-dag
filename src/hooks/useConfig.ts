import { useContext } from "react";
import ConfigContext from "../contexts/ConfigContext.ts";
import type { StDagConfig } from "../store/types.ts";

export default function useConfig(): StDagConfig {
  const value = useContext(ConfigContext);
  if (!value) {
    throw new Error("useConfig 必须在 <StDagProvider> 或 <StDag> 内部使用");
  }
  return value;
}
