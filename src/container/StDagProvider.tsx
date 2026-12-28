import { useEffect, useReducer, useRef } from "react";
import type { ReactNode } from "react";
import ConfigContext from "../contexts/ConfigContext.ts";
import DataContext from "../contexts/DataContext.ts";
import DispatchContext from "../contexts/DispatchContext.ts";
import ReactiveContext from "../contexts/ReactiveContext.ts";
import { initStDagState } from "../store/initialState.ts";
import stDagReducer from "../store/storeReducer.ts";
import type { StDagProps } from "../types/canvas.ts";
import useStDagController from "../hooks/useStDagController.ts";

export interface StDagProviderProps {
  children?: ReactNode;
  /** 初始 props（通常由 Wrapper 传入）；外部裸 Provider 时由 StoreUpdater 首次挂载补齐 */
  initialProps?: StDagProps;
  /** 当前画布实例 id，供 Config 层与 Portal 使用 */
  uid?: string;
  /** Wrapper 已用初始 props 播种状态时为 true */
  initialSeeded?: boolean;
}

interface ReducerInit {
  props: StDagProps;
  uid: string;
  seeded: boolean;
}

function initReducerArg(
  initialProps?: StDagProps,
  uid?: string,
  initialSeeded?: boolean,
): ReducerInit {
  return {
    props: initialProps ?? {},
    uid: uid ?? initialProps?.id ?? "",
    seeded: initialSeeded ?? initialProps !== undefined,
  };
}

/**
 * 画布全局状态层：单 reducer 状态树 + 四层 Context（Dispatch / Config / Data / Reactive）。
 * 一个 Provider 对应一个画布实例；内部组件与兄弟组件通过四层 hooks 读写状态。
 */
export default function StDagProvider({
  children,
  initialProps,
  uid,
  initialSeeded,
}: StDagProviderProps) {
  const initRef = useRef<ReducerInit | null>(null);
  if (!initRef.current) {
    initRef.current = initReducerArg(initialProps, uid, initialSeeded);
  }
  const [state, dispatch] = useReducer(stDagReducer, initRef.current, (init) =>
    initStDagState(init.props, { uid: init.uid, seeded: init.seeded }),
  );

  const dataValue = useStDagController(state, dispatch);

  useEffect(() => {
    const root = state.config.domNode;
    if (!root) return;
    root.setAttribute("data-panning", state.reactive.isPanning ? "true" : "false");
    root.setAttribute("data-moving", state.reactive.isMoving ? "true" : "false");
  }, [state.config.domNode, state.reactive.isMoving, state.reactive.isPanning]);

  return (
    <DispatchContext.Provider value={dispatch}>
      <ConfigContext.Provider value={state.config}>
        <DataContext.Provider value={dataValue}>
          <ReactiveContext.Provider value={state.reactive}>{children}</ReactiveContext.Provider>
        </DataContext.Provider>
      </ConfigContext.Provider>
    </DispatchContext.Provider>
  );
}
