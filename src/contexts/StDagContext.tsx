import { useMemo } from "react";
import useData from "../hooks/useData.ts";
import useReactive from "../hooks/useReactive.ts";
import type {
  NodeMoveStart,
  StDagCapabilitiesContextValue,
  StDagContextValue,
  StDagSelectionContextValue,
  StDagSitesContextValue,
} from "../store/types.ts";

export type {
  NodeMoveStart,
  StDagCapabilitiesContextValue,
  StDagContextValue,
  StDagSelectionContextValue,
  StDagSitesContextValue,
};

export function useStDagCapabilities(): StDagCapabilitiesContextValue {
  return useData().capabilities;
}

export function useStDagSites(): StDagSitesContextValue {
  const data = useData();
  return useMemo<StDagSitesContextValue>(
    () => ({
      sites: data.sites,
      dropSites: data.resolvedDropSites
        ? {
            size: data.resolvedDropSites.size,
            renderSite: data.resolvedDropSites.renderSite,
            options: data.resolvedDropSites.options,
          }
        : null,
    }),
    [data.resolvedDropSites, data.sites],
  );
}

export function useStDagSelection(): StDagSelectionContextValue {
  const { selectedNodeId } = useData();
  return useMemo(() => ({ selectedNodeId }), [selectedNodeId]);
}

/** 兼容入口：从四层状态组合出公开上下文值；内部组件使用各自的窄 hooks */
export function useStDagContext(): StDagContextValue {
  const data = useData();
  const reactive = useReactive();
  return useMemo(
    () => ({
      ...data.capabilities,
      viewport: reactive.viewport,
      selectedNodeId: data.selectedNodeId,
      sites: data.sites,
    }),
    [data.capabilities, data.selectedNodeId, data.sites, reactive.viewport],
  );
}
