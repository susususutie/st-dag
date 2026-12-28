import { initStDagState } from "./initialState.ts";
import type { StDagAction, StDagState } from "./types.ts";

function mergeChanged<T extends object>(current: T, patch: Partial<T>): T {
  let changed = false;
  for (const key of Object.keys(patch) as Array<keyof T>) {
    if (!Object.is(current[key], patch[key])) {
      changed = true;
      break;
    }
  }
  return changed ? { ...current, ...patch } : current;
}

/** 四层状态共用的 reducer：Config / Data / Reactive 分别保持引用稳定 */
export default function stDagReducer(state: StDagState, action: StDagAction): StDagState {
  switch (action.type) {
    case "setConfig": {
      const config = mergeChanged(state.config, action.payload);
      return config === state.config ? state : { ...state, config };
    }
    case "setData": {
      const data = mergeChanged(state.data, action.payload);
      return data === state.data ? state : { ...state, data };
    }
    case "setReactive": {
      const reactive = mergeChanged(state.reactive, action.payload);
      return reactive === state.reactive ? state : { ...state, reactive };
    }
    case "hydrate": {
      if (state.data.seeded) return state;
      const initial = initStDagState(action.payload.props, {
        uid: action.payload.uid,
        seeded: true,
      });
      return {
        config: { ...initial.config, domNode: state.config.domNode },
        data: initial.data,
        reactive: initial.reactive,
      };
    }
    case "reset":
      return initStDagState({});
  }
}
