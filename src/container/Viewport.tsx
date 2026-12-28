import DragSitesLayer from "../components/DragSitesLayer.tsx";
import NodeGhost from "../components/NodeGhost.tsx";
import useReactive from "../hooks/useReactive.ts";
import EdgeRenderer from "./EdgeRenderer.tsx";
import NodeRenderer from "./NodeRenderer.tsx";

/** 画布视口层：应用 Reactive 层 transform，组合边/节点/Portal 占位/点位/幽灵 */
export default function Viewport() {
  const reactive = useReactive();
  const { viewport } = reactive;
  const transform = `translate(${viewport.x}px, ${viewport.y}px) scale(${viewport.zoom})`;

  return (
    <div className="st__viewport" data-st-viewport="" style={{ transform }}>
      <EdgeRenderer />
      <NodeRenderer />
      <div className="st__viewport-portal" data-st-viewport-portal />
      <DragSitesLayer />
      <NodeGhost />
    </div>
  );
}
