import { createContext } from "react";
import type { Dispatch } from "react";
import type { StDagAction } from "../store/types.ts";

const DispatchContext = createContext<Dispatch<StDagAction> | undefined>(undefined);

export default DispatchContext;
