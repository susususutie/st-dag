import { useEffect, useRef } from "react";
import useDispatch from "../hooks/useDispatch.ts";
import { resolveStDagConfig, ST_DAG_CONFIG_KEYS } from "../store/props.ts";
import type { StDagResolvedConfig } from "../store/props.ts";
import type { StDagData } from "../store/types.ts";
import type { StDagProps } from "../types/canvas.ts";

export type StoreUpdaterProps = Omit<StDagProps, "children" | "style" | "className" | "ref"> & {
  uid: string;
};

function sameResolvedProp<K extends keyof StDagResolvedConfig>(
  previous: StDagResolvedConfig,
  next: StDagResolvedConfig,
  key: K,
): boolean {
  return Object.is(previous[key], next[key]);
}

/**
 * 同步 StDag props 到四层 store：不渲染 DOM。
 * 与 StDagProvider 的 initState 共用 resolveStDagConfig / resolveInitialGraph 解析逻辑。
 */
export default function StoreUpdater(props: StoreUpdaterProps) {
  const dispatch = useDispatch();
  const initialRef = useRef({ props: props as StDagProps, uid: props.uid });

  const resolved = resolveStDagConfig(props);
  const previousResolvedRef = useRef(resolved);
  const previousUidRef = useRef(props.uid);
  const previousGraphRef = useRef({ nodes: props.nodes, edges: props.edges });
  const previousControlledRef = useRef({
    nodes: props.nodes !== undefined,
    edges: props.edges !== undefined,
  });

  // 挂载时补齐初始状态（外部裸 Provider 场景），卸载时重置画布实例状态
  useEffect(() => {
    dispatch({ type: "hydrate", payload: initialRef.current });
    return () => {
      dispatch({ type: "reset" });
    };
  }, [dispatch]);

  useEffect(() => {
    const changed: Partial<StDagData> = {};
    const previousResolved = previousResolvedRef.current;
    for (const key of ST_DAG_CONFIG_KEYS) {
      if (!sameResolvedProp(previousResolved, resolved, key)) {
        (changed as Record<string, unknown>)[key] = resolved[key];
      }
    }
    previousResolvedRef.current = resolved;

    if (props.uid !== previousUidRef.current) {
      previousUidRef.current = props.uid;
      dispatch({ type: "setConfig", payload: { uid: props.uid } });
    }

    const nodesControlled = props.nodes !== undefined;
    const edgesControlled = props.edges !== undefined;
    if (
      nodesControlled !== previousControlledRef.current.nodes ||
      edgesControlled !== previousControlledRef.current.edges
    ) {
      changed.nodesControlled = nodesControlled;
      changed.edgesControlled = edgesControlled;
      previousControlledRef.current = { nodes: nodesControlled, edges: edgesControlled };
    }

    const previousGraph = previousGraphRef.current;
    const controlled = nodesControlled || edgesControlled;
    if (
      controlled &&
      (previousGraph.nodes !== props.nodes || previousGraph.edges !== props.edges)
    ) {
      changed.graph = { nodes: props.nodes ?? [], edges: props.edges ?? [] };
    }
    if (previousGraph.nodes !== props.nodes || previousGraph.edges !== props.edges) {
      previousGraphRef.current = { nodes: props.nodes, edges: props.edges };
    }

    if (Object.keys(changed).length > 0) {
      dispatch({ type: "setData", payload: changed });
    }
  });

  return null;
}
