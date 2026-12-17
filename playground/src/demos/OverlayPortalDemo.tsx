import { useEffect, useRef, useState } from "react";
import type { RefObject } from "react";
import { Background, OverlayPortal, StDag, useStDagContext, useViewport } from "st-dag";
import { PORTAL_GRAPH, DemoCheckbox, DemoScene } from "./shared.tsx";

interface HoverInfo {
  x: number;
  y: number;
  nodeId: string | null;
}

function StatusLegend() {
  const { zoom } = useViewport();

  return (
    <div className="demo-portal-legend">
      <strong>OverlayPortal</strong>
      <span>屏幕坐标，不随平移缩放</span>
      <div>主流程 / 成功 / 警告 / 错误</div>
      <span className="demo-value">zoom {Math.round(zoom * 100)}%</span>
    </div>
  );
}

function CursorTooltip({ container }: { container: RefObject<HTMLDivElement | null> }) {
  const { canvasSize } = useStDagContext();
  const [hover, setHover] = useState<HoverInfo | null>(null);

  useEffect(() => {
    const element = container.current;
    if (!element) return;

    const handleMove = (event: PointerEvent) => {
      const rect = element.getBoundingClientRect();
      const target =
        event.target instanceof Element ? event.target.closest("[data-st-dag-node]") : null;
      setHover({
        x: event.clientX - rect.left,
        y: event.clientY - rect.top,
        nodeId: target?.getAttribute("data-node-id") ?? null,
      });
    };
    const handleLeave = () => setHover(null);

    element.addEventListener("pointermove", handleMove);
    element.addEventListener("pointerleave", handleLeave);
    return () => {
      element.removeEventListener("pointermove", handleMove);
      element.removeEventListener("pointerleave", handleLeave);
    };
  }, [container]);

  if (!hover) return null;

  const flipX = hover.x > canvasSize.width - 160;
  const flipY = hover.y > canvasSize.height - 60;

  return (
    <div
      className="demo-portal-cursor"
      aria-hidden="true"
      style={{
        left: hover.x + (flipX ? -16 : 16),
        top: hover.y + (flipY ? -16 : 16),
        transform: `translate(${flipX ? "-100%" : "0"}, ${flipY ? "-100%" : "0"})`,
      }}
    >
      <span>
        屏幕坐标 {Math.round(hover.x)}, {Math.round(hover.y)}
      </span>
      <span>{hover.nodeId ? `节点 ${hover.nodeId}` : "空白区域"}</span>
    </div>
  );
}

function CanvasHint() {
  return <div className="demo-portal-hintbar">拖拽空白平移 · 滚轮缩放 · 点击节点选中</div>;
}

/** OverlayPortal：屏幕坐标层，内容不随画布平移缩放 */
export default function OverlayPortalDemo() {
  const [showLegend, setShowLegend] = useState(true);
  const [showCursor, setShowCursor] = useState(true);
  const [showHint, setShowHint] = useState(true);
  const canvasRef = useRef<HTMLDivElement>(null);

  return (
    <DemoScene
      canvasRef={canvasRef}
      actions={[
        <DemoCheckbox key="legend" label="图例" checked={showLegend} onChange={setShowLegend} />,
        <DemoCheckbox
          key="cursor"
          label="光标提示"
          checked={showCursor}
          onChange={setShowCursor}
        />,
        <DemoCheckbox key="hint" label="底部提示" checked={showHint} onChange={setShowHint} />,
      ]}
    >
      <StDag
        defaultNodes={PORTAL_GRAPH.nodes}
        defaultEdges={PORTAL_GRAPH.edges}
        fitView
        style={{ height: "100%" }}
      >
        <Background variant="dots" />
        <OverlayPortal>
          {showLegend && <StatusLegend />}
          {showCursor && <CursorTooltip container={canvasRef} />}
          {showHint && <CanvasHint />}
        </OverlayPortal>
      </StDag>
    </DemoScene>
  );
}
