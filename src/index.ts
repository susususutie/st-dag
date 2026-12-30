import "./styles/style.css";

// 画布与全局状态
export { default, default as StDag } from "./container/StDag.tsx";
export { default as StDagProvider } from "./container/StDagProvider.tsx";
export type { StDagProviderProps } from "./container/StDagProvider.tsx";

// 状态与交互 hooks
export { default as useStDag } from "./hooks/useStDag.ts";
export { default as useNodes } from "./hooks/useNodes.ts";
export { default as useNode } from "./hooks/useNode.ts";
export { default as useEdges } from "./hooks/useEdges.ts";
export { default as useEdge } from "./hooks/useEdge.ts";
export { default as useViewport } from "./hooks/useViewport.ts";
export { default as useSelection } from "./hooks/useSelection.ts";
export { default as useNodesInitialized } from "./hooks/useNodesInitialized.ts";
export { default as useLayoutStatus } from "./hooks/useLayoutStatus.ts";
export { default as useNodeDragHandle } from "./hooks/useNodeDragHandle.ts";
export { default as useStDagState } from "./hooks/useStDagState.ts";
export type { StDagSetGraph, StDagStateInitial, StDagStateResult } from "./hooks/useStDagState.ts";
export type {
  NodeDragHandleAttributes,
  UseNodeDragHandleOptions,
} from "./hooks/useNodeDragHandle.ts";
export { useStDagContext } from "./contexts/StDagContext.tsx";
export type { StDagContextValue } from "./contexts/StDagContext.tsx";
export type { StDagSnapshot } from "./store/types.ts";

// 节点与画布组件
export { default as NodeDragHandle } from "./components/Nodes/NodeDragHandle.tsx";
export type { NodeDragHandleProps } from "./components/Nodes/NodeDragHandle.tsx";
export { default as Background } from "./additional-components/Background.tsx";
export { default as Controls } from "./additional-components/Controls.tsx";
export { default as ControlButton } from "./additional-components/ControlButton.tsx";
export { default as MiniMap } from "./additional-components/MiniMap.tsx";
export { default as NodeToolbar } from "./additional-components/NodeToolbar.tsx";
export { default as OverlayPortal } from "./components/OverlayPortal.tsx";
export { default as ViewportPortal } from "./components/ViewportPortal.tsx";
export type { BackgroundProps } from "./additional-components/Background.tsx";
export type { ControlsProps } from "./additional-components/Controls.tsx";
export type { ControlButtonProps } from "./additional-components/ControlButton.tsx";
export type { MiniMapProps } from "./additional-components/MiniMap.tsx";
export type { OverlayPortalProps } from "./components/OverlayPortal.tsx";
export type { ViewportPortalProps } from "./components/ViewportPortal.tsx";
export type {
  NodeToolbarAlign,
  NodeToolbarPosition,
  NodeToolbarProps,
} from "./additional-components/NodeToolbar.tsx";

// 公开辅助函数：供自定义 Portal 内容计算节点整体包围盒
export { getNodesBounds } from "./utils/nodes.ts";
export type { NodesBounds } from "./utils/nodes.ts";

export * from "./types/index.ts";
