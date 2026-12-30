import { useCallback, useEffect, useRef, useState } from "react";
import { act, fireEvent, render, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";
import { snapdom } from "@zumer/snapdom";
import ViewportPortal from "../components/ViewportPortal.tsx";
import StDag from "../container/StDag.tsx";
import useLayoutStatus from "../hooks/useLayoutStatus.ts";
import useNodes from "../hooks/useNodes.ts";
import useNodesInitialized from "../hooks/useNodesInitialized.ts";
import type { FitViewOptions, Padding, PositionedNode, StDagHandle } from "../types/canvas.ts";
import type { LayoutEngine, LayoutInput, LayoutResult } from "../types/layout.ts";
import type { Edge, Node, PlanarityChecker } from "../types/st.ts";
import "../styles/style.css";
import { saveScreenshot } from "./_helper.ts";

const EXPORT_ID = "export-image-test-canvas";

const alwaysPlanar: PlanarityChecker = { test: () => ({ planar: true }) };

/** 固定坐标布局：用于构造指定包围盒尺寸的图（大尺寸场景） */
function fixedPositionsEngine(positions: Record<string, { x: number; y: number }>): LayoutEngine {
  return (input: LayoutInput): LayoutResult => ({
    positions: new Map(input.nodes.map((node) => [node.id, positions[node.id] ?? { x: 0, y: 0 }])),
    routes: new Map(),
    status: { certified: true },
  });
}

interface PortalSpec {
  nodeIds: string[];
  padding: number;
}

interface ExportExtra {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

const EMPTY_EXTRA: ExportExtra = { left: 0, right: 0, top: 0, bottom: 0 };

function nodeSize(node: PositionedNode): { width: number; height: number } | null {
  const width = node.measured?.width ?? node.width;
  const height = node.measured?.height ?? node.height;
  if (typeof width !== "number" || typeof height !== "number") return null;
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
    return null;
  }
  return { width, height };
}

function getPortalRect(nodes: PositionedNode[], portal: PortalSpec) {
  const members = nodes.filter((node) => portal.nodeIds.includes(node.id));
  if (members.length === 0) return null;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const node of members) {
    const size = nodeSize(node);
    if (!size) return null;
    minX = Math.min(minX, node.position.x);
    minY = Math.min(minY, node.position.y);
    maxX = Math.max(maxX, node.position.x + size.width);
    maxY = Math.max(maxY, node.position.y + size.height);
  }
  return {
    x: minX - portal.padding,
    y: minY - portal.padding,
    width: maxX - minX + portal.padding * 2,
    height: maxY - minY + portal.padding * 2,
  };
}

function PortalBox({ spec }: { spec: PortalSpec }) {
  const status = useLayoutStatus();
  const nodes = useNodes();
  if (!status?.certified) return null;
  const rect = getPortalRect(nodes, spec);
  if (!rect) return null;
  return (
    <div
      data-testid="export-portal-box"
      style={{
        position: "absolute",
        left: rect.x,
        top: rect.y,
        width: rect.width,
        height: rect.height,
        boxSizing: "border-box",
        border: "4px solid rgb(124, 58, 237)",
        pointerEvents: "none",
      }}
    />
  );
}

function getPortalExtras(nodes: PositionedNode[], portal: PortalSpec): ExportExtra {
  const rect = getPortalRect(nodes, portal);
  if (!rect) return EMPTY_EXTRA;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const node of nodes) {
    const size = nodeSize(node);
    if (!size) continue;
    minX = Math.min(minX, node.position.x);
    minY = Math.min(minY, node.position.y);
    maxX = Math.max(maxX, node.position.x + size.width);
    maxY = Math.max(maxY, node.position.y + size.height);
  }
  if (!Number.isFinite(minX)) return EMPTY_EXTRA;
  return {
    left: Math.max(0, minX - rect.x),
    top: Math.max(0, minY - rect.y),
    right: Math.max(0, rect.x + rect.width - maxX),
    bottom: Math.max(0, rect.y + rect.height - maxY),
  };
}

/** 导出画布就绪：等布局认证、节点测量与字体加载完成后再截取 */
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

interface ExportTask {
  width: number;
  height: number;
  backgroundColor: string;
  fitPadding: Padding;
  includePortal: boolean;
}

interface ExportHarnessProps {
  nodes: Node[];
  edges: Edge[];
  layoutEngine?: LayoutEngine;
  portal?: PortalSpec;
  includePortal?: boolean;
  exportPadding?: number;
  exportBackgroundColor?: string;
  canvasWidth?: number;
  canvasHeight?: number;
  onExported: (blob: Blob) => void;
  onExportError?: (error: unknown) => void;
}

/** 测试用导出器：按 README 配方挂离屏 1:1 导出画布并交给 snapdom 截取 */
function ExportHarness(props: ExportHarnessProps) {
  const {
    nodes,
    edges,
    layoutEngine,
    portal,
    includePortal = false,
    exportPadding = 32,
    exportBackgroundColor = "#ffffff",
    canvasWidth = 900,
    canvasHeight = 400,
    onExported,
    onExportError,
  } = props;
  const ref = useRef<StDagHandle>(null);
  const taskRef = useRef<ExportTask | null>(null);
  const [task, setTask] = useState<ExportTask | null>(null);

  const startExport = () => {
    const measured = (ref.current?.getNodes() ?? []).flatMap((node) => {
      const size = nodeSize(node);
      return size ? [{ node, size }] : [];
    });
    if (measured.length === 0) return;
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const { node, size } of measured) {
      minX = Math.min(minX, node.position.x);
      minY = Math.min(minY, node.position.y);
      maxX = Math.max(maxX, node.position.x + size.width);
      maxY = Math.max(maxY, node.position.y + size.height);
    }
    const bounds = { minX, minY, maxX, maxY, width: maxX - minX, height: maxY - minY };
    const withPortal = Boolean(includePortal && portal);
    const measuredNodes = measured.map((item) => item.node);
    const extra = withPortal && portal ? getPortalExtras(measuredNodes, portal) : EMPTY_EXTRA;
    const next: ExportTask = {
      width: Math.ceil(bounds.width + extra.left + extra.right + exportPadding * 2),
      height: Math.ceil(bounds.height + extra.top + extra.bottom + exportPadding * 2),
      backgroundColor: exportBackgroundColor,
      includePortal: withPortal,
      fitPadding: {
        source: exportPadding + extra.left,
        target: exportPadding + extra.right,
        start: exportPadding + extra.top,
        end: exportPadding + extra.bottom,
      },
    };
    taskRef.current = next;
    setTask(next);
  };

  const capture = useCallback(async () => {
    const current = taskRef.current;
    if (!current) return;
    taskRef.current = null;
    const element = document.getElementById(EXPORT_ID);
    if (!element) {
      setTask(null);
      onExportError?.(new Error("找不到导出画布"));
      return;
    }
    try {
      const shot = await snapdom(element, { backgroundColor: current.backgroundColor, dpr: 1 });
      const blob = await shot.toBlob({ format: "png", scale: 1, dpr: 1 });
      setTask(null);
      onExported(blob);
    } catch (error) {
      setTask(null);
      onExportError?.(error);
    }
  }, [onExported, onExportError]);

  return (
    <>
      <button type="button" onClick={startExport}>
        导出 PNG
      </button>
      <StDag
        ref={ref}
        nodes={nodes}
        edges={edges}
        layoutEngine={layoutEngine}
        planarity={alwaysPlanar}
        width={canvasWidth}
        height={canvasHeight}
        fitView
      >
        {portal ? (
          <ViewportPortal>
            <PortalBox spec={portal} />
          </ViewportPortal>
        ) : null}
      </StDag>
      {task ? (
        <div style={{ position: "fixed", left: -100000, top: 0 }} aria-hidden="true">
          <StDag
            id={EXPORT_ID}
            nodes={nodes}
            edges={edges}
            layoutEngine={layoutEngine}
            planarity={alwaysPlanar}
            width={task.width}
            height={task.height}
            fitView={{ padding: task.fitPadding, minZoom: 1, maxZoom: 1 } as FitViewOptions}
          >
            {task.includePortal && portal ? (
              <ViewportPortal>
                <PortalBox spec={portal} />
              </ViewportPortal>
            ) : null}
            <ExportReady onReady={capture} />
          </StDag>
        </div>
      ) : null}
    </>
  );
}

interface PngAnalysis {
  width: number;
  height: number;
  background: [number, number, number, number];
  bbox: { minX: number; minY: number; maxX: number; maxY: number };
  purplePixels: number;
  pixelHash: number;
}

/** 解码导出 PNG：读取真实像素尺寸、背景色、非背景包围盒与像素哈希 */
async function analyzePng(blob: Blob): Promise<PngAnalysis> {
  const bitmap = await createImageBitmap(blob);
  const canvas = document.createElement("canvas");
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) throw new Error("无法创建 2D 上下文");
  context.drawImage(bitmap, 0, 0);
  bitmap.close();
  const { width, height } = canvas;
  const data = context.getImageData(0, 0, width, height).data;
  const background: [number, number, number, number] = [data[0], data[1], data[2], data[3]];
  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;
  let purplePixels = 0;
  let pixelHash = 2166136261;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const index = (y * width + x) * 4;
      const r = data[index];
      const g = data[index + 1];
      const b = data[index + 2];
      const a = data[index + 3];
      pixelHash = Math.imul(pixelHash ^ ((r << 24) | (g << 16) | (b << 8) | a), 16777619) >>> 0;
      const diff =
        Math.abs(r - background[0]) +
        Math.abs(g - background[1]) +
        Math.abs(b - background[2]) +
        Math.abs(a - background[3]);
      if (diff <= 24) continue;
      if (x < minX) minX = x;
      if (y < minY) minY = y;
      if (x > maxX) maxX = x;
      if (y > maxY) maxY = y;
      if (b > r + 30 && b > g + 30) purplePixels++;
    }
  }
  return { width, height, background, bbox: { minX, minY, maxX, maxY }, purplePixels, pixelHash };
}

interface ExportDriver {
  blob: Blob | null;
  error: unknown;
}

function createDriver(): ExportDriver & {
  onExported: (blob: Blob) => void;
  onExportError: (e: unknown) => void;
} {
  const driver = {
    blob: null as Blob | null,
    error: null as unknown,
    onExported: (blob: Blob) => {
      driver.blob = blob;
    },
    onExportError: (error: unknown) => {
      driver.error = error;
    },
  };
  return driver;
}

async function triggerExport(container: HTMLElement, driver: ExportDriver): Promise<PngAnalysis> {
  driver.blob = null;
  driver.error = null;
  await act(async () => {
    fireEvent.click(container.querySelector("button")!);
  });
  await waitFor(
    () => {
      expect(driver.error).toBeNull();
      expect(driver.blob).toBeInstanceOf(Blob);
    },
    { timeout: 90_000 },
  );
  return analyzePng(driver.blob!);
}

/** 读取主画布节点在图坐标系下的真实包围盒（不依赖导出画布） */
function readNodeBounds(root: ParentNode) {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  const nodes = [...root.querySelectorAll<HTMLElement>(".st-dag [data-st-node]")].filter(
    (element) => element.offsetWidth > 0 && element.offsetHeight > 0,
  );
  for (const element of nodes) {
    const matrix = new DOMMatrixReadOnly(getComputedStyle(element).transform);
    const x = matrix.e;
    const y = matrix.f;
    const width = element.offsetWidth;
    const height = element.offsetHeight;
    minX = Math.min(minX, x);
    minY = Math.min(minY, y);
    maxX = Math.max(maxX, x + width);
    maxY = Math.max(maxY, y + height);
  }
  return { minX, minY, maxX, maxY, width: maxX - minX, height: maxY - minY };
}

async function waitForCanvasReady(container: HTMLElement, expectedNodes: number) {
  await waitFor(() => {
    const nodes = [...container.querySelectorAll(".st-dag [data-st-node]")];
    expect(nodes.length).toBe(expectedNodes);
    expect(nodes.every((element) => (element as HTMLElement).offsetWidth > 0)).toBe(true);
  });
}

const CHAIN_NODES: Node[] = [
  { id: "s", width: 120, height: 40 },
  { id: "a", width: 120, height: 40 },
  { id: "t", width: 120, height: 40 },
];
const CHAIN_EDGES: Edge[] = [
  { source: "s", target: "a" },
  { source: "a", target: "t" },
];

const PORTAL_NODES: Node[] = [
  { id: "s", width: 80, height: 36 },
  { id: "a", width: 80, height: 36 },
  { id: "b", width: 80, height: 36 },
  { id: "t", width: 80, height: 36 },
];
const PORTAL_EDGES: Edge[] = [
  { source: "s", target: "a" },
  { source: "s", target: "b" },
  { source: "a", target: "t" },
  { source: "b", target: "t" },
];
const PORTAL_SPEC: PortalSpec = { nodeIds: ["a", "b"], padding: 28 };

const LARGE_NODES: Node[] = [
  { id: "s", width: 120, height: 40 },
  { id: "a", width: 120, height: 40 },
  { id: "t", width: 120, height: 40 },
];
const LARGE_EDGES: Edge[] = [
  { source: "s", target: "a" },
  { source: "a", target: "t" },
];
const LARGE_ENGINE = fixedPositionsEngine({
  s: { x: 0, y: 0 },
  a: { x: 2500, y: 0 },
  t: { x: 5300, y: 0 },
});

describe("导出图片配方（snapdom，真实浏览器）", () => {
  it("按内容包围盒与 padding 1:1 导出，背景色/config 可配且不受主画布视口影响", async () => {
    const driver = createDriver();
    const { container } = render(
      <ExportHarness
        nodes={CHAIN_NODES}
        edges={CHAIN_EDGES}
        exportPadding={36}
        exportBackgroundColor="#ffcc00"
        onExported={driver.onExported}
        onExportError={driver.onExportError}
      />,
    );
    await waitForCanvasReady(container, 3);
    const bounds = readNodeBounds(container);
    expect(bounds.width).toBeGreaterThan(0);

    const first = await triggerExport(container, driver);
    expect(first.width).toBe(Math.ceil(bounds.width + 72));
    expect(first.height).toBe(Math.ceil(bounds.height + 72));
    expect(first.background).toEqual([255, 204, 0, 255]);
    expect(first.bbox.minX).toBe(36);
    expect(first.bbox.minY).toBe(36);
    expect(first.bbox.maxX).toBe(36 + Math.round(bounds.width) - 1);
    expect(first.bbox.maxY).toBe(36 + Math.round(bounds.height) - 1);
    await saveScreenshot();

    const viewportBefore = container.querySelector<HTMLElement>(".st-dag [data-st-viewport]")!.style
      .transform;
    const zoomElement = container.querySelector<HTMLElement>(".st-dag .st__zoom")!;
    await act(async () => {
      fireEvent.wheel(zoomElement, { deltaY: -400, clientX: 200, clientY: 150 });
    });
    await waitFor(() => {
      const viewportAfter = container.querySelector<HTMLElement>(".st-dag [data-st-viewport]")!
        .style.transform;
      expect(viewportAfter).not.toBe(viewportBefore);
    });

    const second = await triggerExport(container, driver);
    expect(second.width).toBe(first.width);
    expect(second.height).toBe(first.height);
    expect(second.bbox).toEqual(first.bbox);
    expect(second.background).toEqual(first.background);
    expect(second.pixelHash).toBe(first.pixelHash);
  }, 60_000);

  it("ViewportPortal 内容默认不进导出，显式包含时外扩量计入尺寸且四边 padding 仍准确", async () => {
    const excludedDriver = createDriver();
    const firstView = render(
      <ExportHarness
        nodes={PORTAL_NODES}
        edges={PORTAL_EDGES}
        portal={PORTAL_SPEC}
        includePortal={false}
        exportPadding={24}
        exportBackgroundColor="#e6f7ff"
        onExported={excludedDriver.onExported}
        onExportError={excludedDriver.onExportError}
      />,
    );
    await waitForCanvasReady(firstView.container, 4);
    await waitFor(() =>
      expect(firstView.container.querySelector('[data-testid="export-portal-box"]')).toBeTruthy(),
    );
    const excludedBounds = readNodeBounds(firstView.container);
    const excluded = await triggerExport(firstView.container, excludedDriver);
    expect(excluded.width).toBe(Math.ceil(excludedBounds.width + 48));
    expect(excluded.height).toBe(Math.ceil(excludedBounds.height + 48));
    expect(excluded.purplePixels).toBe(0);
    expect(excluded.bbox.minX).toBe(24);
    expect(excluded.bbox.minY).toBe(24);
    expect(excluded.bbox.maxX).toBe(24 + Math.round(excludedBounds.width) - 1);
    expect(excluded.bbox.maxY).toBe(24 + Math.round(excludedBounds.height) - 1);
    firstView.unmount();

    const includedDriver = createDriver();
    const secondView = render(
      <ExportHarness
        nodes={PORTAL_NODES}
        edges={PORTAL_EDGES}
        portal={PORTAL_SPEC}
        includePortal
        exportPadding={24}
        exportBackgroundColor="#e6f7ff"
        onExported={includedDriver.onExported}
        onExportError={includedDriver.onExportError}
      />,
    );
    await waitForCanvasReady(secondView.container, 4);
    await waitFor(() =>
      expect(secondView.container.querySelector('[data-testid="export-portal-box"]')).toBeTruthy(),
    );
    const includedBounds = readNodeBounds(secondView.container);
    const portalBox = secondView.container.querySelector<HTMLElement>(
      '[data-testid="export-portal-box"]',
    )!;
    const portalRect = {
      x: parseFloat(portalBox.style.left),
      y: parseFloat(portalBox.style.top),
      width: parseFloat(portalBox.style.width),
      height: parseFloat(portalBox.style.height),
    };
    const extraLeft = Math.max(0, includedBounds.minX - portalRect.x);
    const extraTop = Math.max(0, includedBounds.minY - portalRect.y);
    const extraRight = Math.max(
      0,
      portalRect.x + portalRect.width - (includedBounds.minX + includedBounds.width),
    );
    const extraBottom = Math.max(
      0,
      portalRect.y + portalRect.height - (includedBounds.minY + includedBounds.height),
    );
    expect(extraTop + extraBottom + extraLeft + extraRight).toBeGreaterThan(0);
    const included = await triggerExport(secondView.container, includedDriver);
    expect(included.width).toBe(Math.ceil(includedBounds.width + extraLeft + extraRight + 48));
    expect(included.height).toBe(Math.ceil(includedBounds.height + extraTop + extraBottom + 48));
    expect(included.purplePixels).toBeGreaterThan(0);
    // 组框外扩并入 fitView padding 后，最外层内容仍正好距画布边缘 padding
    expect(included.bbox.minX).toBe(24);
    expect(included.bbox.minY).toBe(24);
    expect(included.bbox.maxX).toBe(included.width - 25);
    expect(included.bbox.maxY).toBe(included.height - 25);
    await saveScreenshot();
  }, 60_000);

  it("超出主画布视口的宽图仍按完整内容导出，不裁剪不缩放", async () => {
    const driver = createDriver();
    const { container } = render(
      <ExportHarness
        nodes={LARGE_NODES}
        edges={LARGE_EDGES}
        layoutEngine={LARGE_ENGINE}
        canvasWidth={900}
        canvasHeight={300}
        exportPadding={24}
        exportBackgroundColor="#ffe6e6"
        onExported={driver.onExported}
        onExportError={driver.onExportError}
      />,
    );
    await waitForCanvasReady(container, 3);
    const analysis = await triggerExport(container, driver);
    expect(analysis.width).toBe(5420 + 48);
    expect(analysis.height).toBe(40 + 48);
    expect(analysis.bbox.minX).toBe(24);
    expect(analysis.bbox.minY).toBe(24);
    expect(analysis.bbox.maxX).toBe(24 + 5420 - 1);
    expect(analysis.bbox.maxY).toBe(24 + 40 - 1);
    expect(analysis.background).toEqual([255, 230, 230, 255]);
  }, 60_000);

  it("超过单 canvas 尺寸上限的超长图仍按原始 1:1 像素尺寸导出", async () => {
    const driver = createDriver();
    const engine = fixedPositionsEngine({
      s: { x: 0, y: 0 },
      a: { x: 16400, y: 0 },
      t: { x: 32800, y: 0 },
    });
    const { container } = render(
      <ExportHarness
        nodes={LARGE_NODES}
        edges={LARGE_EDGES}
        layoutEngine={engine}
        canvasWidth={900}
        canvasHeight={300}
        exportPadding={16}
        exportBackgroundColor="#ffffff"
        onExported={driver.onExported}
        onExportError={driver.onExportError}
      />,
    );
    await waitForCanvasReady(container, 3);
    const analysis = await triggerExport(container, driver);
    // 32920 + 32 = 32952，宽于 Chrome 单 canvas 上限（32767）
    expect(analysis.width).toBe(32952);
    expect(analysis.height).toBe(72);
    expect(analysis.bbox.minX).toBe(16);
    expect(analysis.bbox.minY).toBe(16);
    expect(analysis.bbox.maxX).toBe(16 + 32920 - 1);
    expect(analysis.bbox.maxY).toBe(16 + 40 - 1);
  }, 120_000);
});
