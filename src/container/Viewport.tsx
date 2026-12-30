import SitesLayer from "../components/SitesLayer.tsx";
import NodeGhost from "../components/NodeGhost.tsx";
import useData from "../hooks/useData.ts";
import useReactive from "../hooks/useReactive.ts";
import EdgeRenderer from "./EdgeRenderer.tsx";
import NodeRenderer from "./NodeRenderer.tsx";

/** 画布视口层：应用 Reactive 层 transform，组合边/节点/Portal 占位/点位/幽灵 */
export default function Viewport() {
  const data = useData();
  const reactive = useReactive();
  const { viewport, initialFitDone } = reactive;
  const transform = `translate(${viewport.x}px, ${viewport.y}px) scale(${viewport.zoom})`;
  // fitView 开启时在首次自动适配完成前不显示内容；隐藏仍参与布局与测量，不会推迟 fit 所需数据
  const waitingInitialFit = Boolean(data.fitView) && !initialFitDone && data.layoutError === null;

  return (
    <div
      className="st__viewport"
      data-st-viewport=""
      style={{ transform, visibility: waitingInitialFit ? "hidden" : undefined }}
    >
      <EdgeRenderer />
      <NodeRenderer />
      <div className="st__viewport-portal" data-st-viewport-portal />
      <SitesLayer />
      <NodeGhost />
    </div>
  );
}
