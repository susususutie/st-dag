import { useCallback, useEffect, useRef, useState } from "react";
import {
  StDag,
  getNodesBounds,
  useLayoutStatus,
  useNodesInitialized,
  type StDagHandle,
} from "st-dag";
import { COMPLEX_GRAPH, DemoRange, DemoScene } from "./shared.tsx";

const EXPORT_CANVAS_ID = "export-image-demo-canvas";

interface ExportTask {
  width: number;
  height: number;
  padding: number;
  backgroundColor: string;
}

/** 导出画布就绪：等布局认证、节点测量与字体就绪后再截取 */
function ExportReady({ onReady }: { onReady: () => void }) {
  const certified = Boolean(useLayoutStatus()?.certified);
  const initialized = useNodesInitialized();

  useEffect(() => {
    if (!certified || !initialized) return;
    let cancelled = false;
    void (async () => {
      await document.fonts.ready;
      await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
      if (!cancelled) onReady();
    })();
    return () => {
      cancelled = true;
    };
  }, [certified, initialized, onReady]);

  return null;
}

/** 离屏导出画布：尺寸 = 内容包围盒 + 四边 padding，fitView 固定 1:1，截完新页面打开 PNG */
function ExportSurface({ task, onDone }: { task: ExportTask; onDone: () => void }) {
  const startedRef = useRef(false);
  const capture = useCallback(async () => {
    if (startedRef.current) return;
    startedRef.current = true;
    const element = document.getElementById(EXPORT_CANVAS_ID);
    if (!element) {
      onDone();
      return;
    }
    try {
      // 截图库只在导出时按需加载，不进入业务首屏包
      const { snapdom } = await import("@zumer/snapdom");
      const shot = await snapdom(element, { backgroundColor: task.backgroundColor, dpr: 1 });
      const blob = await shot.toBlob({ format: "png", scale: 1, dpr: 1 });
      const url = URL.createObjectURL(blob);
      window.open(url, "_blank", "noopener,noreferrer");
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } finally {
      onDone();
    }
  }, [onDone, task.backgroundColor]);

  return (
    <div style={{ position: "fixed", left: -100000, top: 0 }} aria-hidden="true">
      <StDag
        id={EXPORT_CANVAS_ID}
        defaultNodes={COMPLEX_GRAPH.nodes}
        defaultEdges={COMPLEX_GRAPH.edges}
        width={task.width}
        height={task.height}
        fitView={{ padding: task.padding, minZoom: 1, maxZoom: 1 }}
      >
        <ExportReady onReady={capture} />
      </StDag>
    </div>
  );
}

/** 导出图片：离屏 1:1 重绘整图后交给 snapdom 生成 PNG，在新页面打开 */
export default function ExportImageDemo() {
  const canvasRef = useRef<StDagHandle>(null);
  const [padding, setPadding] = useState(48);
  const [backgroundColor, setBackgroundColor] = useState("#ffffff");
  const [task, setTask] = useState<ExportTask | null>(null);

  const handleDone = useCallback(() => setTask(null), []);

  const handleExport = () => {
    const bounds = getNodesBounds(canvasRef.current?.getNodes() ?? []);
    if (!bounds) return;
    setTask({
      width: Math.ceil(bounds.width + padding * 2),
      height: Math.ceil(bounds.height + padding * 2),
      padding,
      backgroundColor,
    });
  };

  return (
    <DemoScene
      actions={[
        <DemoRange
          key="padding"
          label="padding"
          min={0}
          max={120}
          step={8}
          value={padding}
          suffix="px"
          onChange={setPadding}
        />,
        <label key="background">
          背景色
          <input
            type="color"
            value={backgroundColor}
            onChange={(event) => setBackgroundColor(event.target.value)}
          />
        </label>,
        <button key="export" type="button" disabled={Boolean(task)} onClick={handleExport}>
          {task ? "导出中…" : "导出 PNG"}
        </button>,
      ]}
    >
      <StDag
        ref={canvasRef}
        defaultNodes={COMPLEX_GRAPH.nodes}
        defaultEdges={COMPLEX_GRAPH.edges}
        fitView
      />
      {task ? <ExportSurface task={task} onDone={handleDone} /> : null}
    </DemoScene>
  );
}
