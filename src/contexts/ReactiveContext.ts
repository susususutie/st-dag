import { createContext } from "react";
import type { StDagReactive } from "../store/types.ts";

const ReactiveContext = createContext<StDagReactive | undefined>(undefined);

export default ReactiveContext;
