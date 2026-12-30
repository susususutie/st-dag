import { useCallback, useEffect, useRef, useState } from "react";
import {
  StDag,
  ViewportPortal,
  getNodesBounds,
  useLayoutStatus,
  useNodes,
  useNodesInitialized,
  type NodesBounds,
  type Padding,
  type PositionedNode,
  type StDagHandle,
} from "st-dag";
import { COMPLEX_GRAPH, DemoCheckbox, DemoRange, DemoScene } from "./shared.tsx";

const EXPORT_CANVAS_ID = "export-image-demo-canvas";
const PORTAL_PADDING = 32;

interface ExportExtra {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

const EMPTY_EXTRA: ExportExtra = { left: 0, right: 0, top: 0, bottom: 0 };

interface ExportTask {
  width: number;
  height: number;
  backgroundColor: string;
  fitPadding: Padding;
  includePortal: boolean;
}

/** 视口层组框：B-1/B-2 两个并行分支节点的外框（图坐标） */
function getBranchRegionRect(nodes: PositionedNode[]) {
  const bounds = getNodesBounds(nodes.filter((node) => node.id === "B-1" || node.id === "B-2"));
  if (!bounds) return null;
  return {
    x: bounds.x - PORTAL_PADDING,
    y: bounds.y - PORTAL_PADDING,
    width: bounds.width + PORTAL_PADDING * 2,
    height: bounds.height + PORTAL_PADDING * 2,
  };
}

function BranchRegion() {
  const status = useLayoutStatus();
  const nodes = useNodes();
  if (!status?.certified) return null;
  const rect = getBranchRegionRect(nodes);
  if (!rect) return null;
  return (
    <div
      className="demo-portal-region"
      style={{ left: rect.x, top: rect.y, width: rect.width, height: rect.height }}
    />
  );
}

/** 只统计有正尺寸的节点（隐藏 junction 节点为 0×0，会让 getNodesBounds 返回 null） */
function getMeasurableNodes(nodes: PositionedNode[]) {
  return nodes.filter((node) => {
    const width = node.measured?.width ?? node.width;
    const height = node.measured?.height ?? node.height;
    return typeof width === "number" && width > 0 && typeof height === "number" && height > 0;
  });
}

/** Portal 组框超出节点包围盒的范围；导出时并入画布尺寸，避免贴边被裁 */
function getPortalExtras(nodes: PositionedNode[], bounds: NodesBounds): ExportExtra {
  const rect = getBranchRegionRect(nodes);
  if (!rect) return EMPTY_EXTRA;
  return {
    left: Math.max(0, bounds.x - rect.x),
    top: Math.max(0, bounds.y - rect.y),
    right: Math.max(0, rect.x + rect.width - (bounds.x + bounds.width)),
    bottom: Math.max(0, rect.y + rect.height - (bounds.y + bounds.height)),
  };
}

/** 导出画布满尺寸后等待布局认证、节点测量与字体就绪，再触发截取 */
function ExportReady({ onReady }: { onReady: () => void }) {
  const status = useLayoutStatus();
  const nodesInitialized = useNodesInitialized();
  const certified = Boolean(status?.certified);

  useEffect(() => {
    if (!certified || !nodesInitialized) return;
    let cancelled = false;
    void (async () => {
      await document.fonts.ready;
      await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
      if (!cancelled) onReady();
    })();
    return () => {
      cancelled = true;
    };
  }, [certified, nodesInitialized, onReady]);

  return null;
}

interface ExportSurfaceProps {
  task: ExportTask;
  onCaptured: (blob: Blob | null, error?: unknown) => void;
}

/** 离屏导出画布：尺寸 = 内容包围盒 + 四边 padding，fitView 固定 1:1，截取根元素 */
function ExportSurface({ task, onCaptured }: ExportSurfaceProps) {
  const startedRef = useRef(false);
  const capture = useCallback(async () => {
    if (startedRef.current) return;
    startedRef.current = true;
    const element = document.getElementById(EXPORT_CANVAS_ID);
    if (!element) {
      onCaptured(null, new Error("找不到导出画布"));
      return;
    }
    try {
      // 截图库只在导出时按需加载，不进入业务首屏包
      const { snapdom } = await import("@zumer/snapdom");
      const shot = await snapdom(element, { backgroundColor: task.backgroundColor, dpr: 1 });
      const blob = await shot.toBlob({ format: "png", scale: 1, dpr: 1 });
      onCaptured(blob);
    } catch (error) {
      onCaptured(null, error);
    }
  }, [onCaptured, task.backgroundColor]);

  return (
    <div className="demo-export-offscreen" aria-hidden="true">
      <StDag
        id={EXPORT_CANVAS_ID}
        defaultNodes={COMPLEX_GRAPH.nodes}
        defaultEdges={COMPLEX_GRAPH.edges}
        width={task.width}
        height={task.height}
        fitView={{ padding: task.fitPadding, minZoom: 1, maxZoom: 1 }}
      >
        {task.includePortal ? (
          <ViewportPortal>
            <BranchRegion />
          </ViewportPortal>
        ) : null}
        <ExportReady onReady={capture} />
      </StDag>
    </div>
  );
}

/** 导出图片：离屏 1:1 重绘整图后交给 snapdom 生成 PNG，支持 padding 与背景色 */
export default function ExportImageDemo() {
  const canvasRef = useRef<StDagHandle>(null);
  const taskRef = useRef<ExportTask | null>(null);
  const previewUrlRef = useRef<string | null>(null);
  const [padding, setPadding] = useState(48);
  const [backgroundColor, setBackgroundColor] = useState("#ffffff");
  const [includePortal, setIncludePortal] = useState(false);
  const [task, setTask] = useState<ExportTask | null>(null);
  const [preview, setPreview] = useState<{ url: string; width: number; height: number } | null>(
    null,
  );
  const [error, setError] = useState<string | null>(null);

  useEffect(
    () => () => {
      if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
    },
    [],
  );

  const handleCaptured = useCallback((blob: Blob | null, captureError?: unknown) => {
    const current = taskRef.current;
    taskRef.current = null;
    setTask(null);
    if (!blob || !current) {
      setError(captureError instanceof Error ? captureError.message : "导出失败");
      return;
    }
    if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
    const url = URL.createObjectURL(blob);
    previewUrlRef.current = url;
    setPreview({ url, width: current.width, height: current.height });
  }, []);

  const handleExport = () => {
    const nodes = getMeasurableNodes(canvasRef.current?.getNodes() ?? []);
    const bounds = getNodesBounds(nodes);
    if (!bounds) {
      setError("画布尚未完成布局或节点尚未测量");
      return;
    }
    const extra = includePortal ? getPortalExtras(nodes, bounds) : EMPTY_EXTRA;
    const next: ExportTask = {
      width: Math.ceil(bounds.width + extra.left + extra.right + padding * 2),
      height: Math.ceil(bounds.height + extra.top + extra.bottom + padding * 2),
      backgroundColor,
      includePortal,
      // direction 默认 LR：source/target 对应左/右，start/end 对应上/下；
      // 把内容外扩并入 fitView padding，使 1:1 布局下最外层内容正好距画布边缘 padding
      fitPadding: {
        source: padding + extra.left,
        target: padding + extra.right,
        start: padding + extra.top,
        end: padding + extra.bottom,
      },
    };
    setError(null);
    taskRef.current = next;
    setTask(next);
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
        <DemoCheckbox
          key="portal"
          label="包含 Portal 组框"
          checked={includePortal}
          onChange={setIncludePortal}
        />,
        <button key="export" type="button" disabled={Boolean(task)} onClick={handleExport}>
          {task ? "导出中…" : "导出 PNG"}
        </button>,
      ]}
      canvas={false}
    >
      <div className="demo-export-layout">
        <div className="demo-export-main">
          <StDag
            ref={canvasRef}
            defaultNodes={COMPLEX_GRAPH.nodes}
            defaultEdges={COMPLEX_GRAPH.edges}
            fitView
          >
            {includePortal ? (
              <ViewportPortal>
                <BranchRegion />
              </ViewportPortal>
            ) : null}
          </StDag>
        </div>
        <aside className="demo-export-preview">
          {error ? <div role="alert">{error}</div> : null}
          {preview ? (
            <>
              <img src={preview.url} alt="导出预览" />
              <div>
                导出尺寸：{preview.width} × {preview.height} px
              </div>
            </>
          ) : (
            <div>点击「导出 PNG」后在此预览</div>
          )}
        </aside>
      </div>
      {task ? <ExportSurface task={task} onCaptured={handleCaptured} /> : null}
    </DemoScene>
  );
}
