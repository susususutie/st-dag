import { createContext, useContext } from "react";
import type { FitViewOptions, LayoutSnapshot, StartNodeMoveOptions } from "../types/canvas.ts";
import type { Viewport } from "../types/general.ts";
import type { Dimensions } from "../types/layout.ts";
import type { Direction, Graph } from "../types/st.ts";

/** 附加组件可访问的画布实例能力 */
export interface StDagContextValue {
  /** 当前画布根元素 id，供 Portal 定位 */
  uid: string;
  /** 当前视口，随平移/缩放更新 */
  viewport: Viewport;
  /** 画布实际尺寸（显式 width/height 优先） */
  canvasSize: Dimensions;
  minZoom: number;
  maxZoom: number;
  /** 当前选中节点 id */
  selectedNodeId: string | null;
  /** 画布主方向 */
  direction: Direction;
  /** 直接替换视口；供 MiniMap 等组件做点击定位 */
  setViewport: (viewport: Viewport) => void;
  fitView: (options?: FitViewOptions) => void;
  /** 围绕画布中心放大 */
  zoomIn: () => void;
  /** 围绕画布中心缩小 */
  zoomOut: () => void;
  getViewport: () => Viewport;
  getGraph: () => Graph;
  getLayoutSnapshot: () => LayoutSnapshot | null;
  /** 开始节点移动指针拖拽会话；由整节点或抓手在 pointerdown 时调用 */
  startNodeMove: (
    nodeId: string,
    event: { clientX: number; clientY: number; pointerId: number; button: number },
    options?: StartNodeMoveOptions,
  ) => void;
}

export const StDagContext = createContext<StDagContextValue | null>(null);

export function useStDagContext(): StDagContextValue {
  const context = useContext(StDagContext);
  if (!context) {
    throw new Error("useStDagContext 必须在 <StDag> 内部使用：缺少 StDagContext.Provider");
  }
  return context;
}
