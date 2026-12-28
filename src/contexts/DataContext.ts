import { createContext } from "react";
import type { StDagDataContextValue } from "../store/types.ts";

const DataContext = createContext<StDagDataContextValue | undefined>(undefined);

export default DataContext;
