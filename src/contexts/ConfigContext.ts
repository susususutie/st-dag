import { createContext } from "react";
import type { StDagConfig } from "../store/types.ts";

const ConfigContext = createContext<StDagConfig | undefined>(undefined);

export default ConfigContext;
