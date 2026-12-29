import { describe, expect, it } from "vite-plus/test";
import type { LayoutSnapshot } from "../../types/canvas.ts";
import {
  computeContentViewport,
  getContentBounds,
  normalizeFitViewOptions,
  resolveFitZoomRange,
} from "../fit-view.ts";

const canvasSize = { width: 800, height: 400 };
const bounds = { minX: 0, minY: 0, maxX: 500, maxY: 40 };

describe("fit-view 工具", () => {
  it("normalizeFitViewOptions 过滤非法值、钳制负 padding 并保留原引用", () => {
    const raw = {
      padding: { source: 10, target: -5, start: Number.NaN, end: 20 },
      minZoom: 0,
      maxZoom: 1.5,
    };
    expect(normalizeFitViewOptions(raw)).toEqual({
      padding: { source: 10, target: 0, end: 20 },
      maxZoom: 1.5,
    });
    expect(normalizeFitViewOptions({ padding: -4 })).toEqual({ padding: 0 });

    const valid = { padding: { source: 10 }, minZoom: 0.8, maxZoom: 1.5 };
    expect(normalizeFitViewOptions(valid)).toBe(valid);
  });

  it("resolveFitZoomRange 与全局范围取交集，交集为空回退全局", () => {
    expect(resolveFitZoomRange(0.5, 2, undefined)).toEqual({ min: 0.5, max: 2 });
    expect(resolveFitZoomRange(0.5, 2, { minZoom: 0.8, maxZoom: 1.5 })).toEqual({
      min: 0.8,
      max: 1.5,
    });
    expect(resolveFitZoomRange(0.5, 2, { minZoom: 0.1, maxZoom: 5 })).toEqual({
      min: 0.5,
      max: 2,
    });
    expect(resolveFitZoomRange(0.5, 2, { minZoom: 3 })).toEqual({ min: 0.5, max: 2 });
    expect(resolveFitZoomRange(0.5, 2, { maxZoom: 0.2 })).toEqual({ min: 0.5, max: 2 });
    expect(resolveFitZoomRange(0.5, 2, { minZoom: 1.5, maxZoom: 1 })).toEqual({
      min: 0.5,
      max: 2,
    });
    expect(resolveFitZoomRange(0.5, 2, { minZoom: Number.NaN, maxZoom: 1.2 })).toEqual({
      min: 0.5,
      max: 1.2,
    });
  });

  it("computeContentViewport 自适应拟合按 fit 选项收紧缩放范围", () => {
    const base = {
      canvasSize,
      bounds,
      direction: "LR" as const,
      defaults: {},
      globalMinZoom: 0.5,
      globalMaxZoom: 2,
      zoom: "fit" as const,
    };
    expect(computeContentViewport(base)?.zoom).toBe(1.472);
    expect(computeContentViewport({ ...base, defaults: { maxZoom: 1 } })?.zoom).toBe(1);
    expect(computeContentViewport({ ...base, defaults: { minZoom: 1.6 } })?.zoom).toBe(1.6);
    expect(
      computeContentViewport({
        ...base,
        defaults: { minZoom: 0.1, maxZoom: 5 },
        options: { maxZoom: 1.2 },
      })?.zoom,
    ).toBe(1.2);
  });

  it("未溢出时居中到安全区，主轴溢出时对齐 source 侧，交叉轴溢出仍居中", () => {
    const base = {
      canvasSize,
      bounds,
      direction: "LR" as const,
      defaults: {},
      globalMinZoom: 0.5,
      globalMaxZoom: 2,
      zoom: 1,
    };
    expect(computeContentViewport(base)).toEqual({ zoom: 1, x: 150, y: 180 });

    expect(
      computeContentViewport({
        ...base,
        bounds: { ...bounds, maxX: 1000 },
        defaults: { padding: { source: 100 } },
      }),
    ).toEqual({ zoom: 1, x: 100, y: 180 });

    expect(
      computeContentViewport({
        ...base,
        bounds: { ...bounds, maxY: 1000 },
      }),
    ).toEqual({ zoom: 1, x: 150, y: -300 });

    expect(
      computeContentViewport({
        ...base,
        direction: "RL",
        bounds: { ...bounds, maxX: 1000 },
        defaults: { padding: { source: 100, target: 70, start: 50, end: 20 } },
      }),
    ).toEqual({ zoom: 1, x: -300, y: 195 });

    expect(
      computeContentViewport({
        ...base,
        direction: "TB",
        bounds: { minX: 0, minY: 0, maxX: 300, maxY: 1000 },
        defaults: { padding: { source: 100, target: 70, start: 50, end: 20 } },
      }),
    ).toEqual({ zoom: 1, x: 265, y: 100 });

    expect(
      computeContentViewport({
        ...base,
        direction: "BT",
        bounds: { minX: 0, minY: 0, maxX: 300, maxY: 1000 },
        defaults: { padding: { source: 100, target: 70, start: 50, end: 20 } },
      }),
    ).toEqual({ zoom: 1, x: 265, y: -700 });
  });

  it("getContentBounds 汇总节点包围盒，缺少尺寸时返回 null", () => {
    const snapshot: LayoutSnapshot = {
      graph: { nodes: [{ id: "a" }, { id: "b" }, { id: "c" }], edges: [] },
      positions: new Map([
        ["a", { x: 10, y: 20 }],
        ["b", { x: 110, y: 80 }],
      ]),
      dimensions: new Map([
        ["a", { width: 100, height: 40 }],
        ["b", { width: 80, height: 30 }],
      ]),
      edgeRoutes: new Map(),
    };
    expect(getContentBounds(snapshot)).toEqual({ minX: 10, minY: 20, maxX: 190, maxY: 110 });

    const missingSize: LayoutSnapshot = {
      ...snapshot,
      graph: { nodes: [{ id: "a" }, { id: "b" }, { id: "c" }], edges: [] },
      positions: new Map([
        ["a", { x: 10, y: 20 }],
        ["c", { x: 0, y: 0 }],
      ]),
      dimensions: snapshot.dimensions,
    };
    expect(getContentBounds(missingSize)).toBeNull();
  });
});
