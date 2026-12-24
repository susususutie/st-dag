import { afterEach, describe, expect, it } from "vite-plus/test";
import { extractCanvasGeometry } from "../dom.ts";
import type { RectLike } from "../dom.ts";
import { getRoundedPath } from "../paths.ts";
import { validateOrthogonalLayout } from "../geometry.ts";

const VIEWPORT = { x: 40, y: -25, zoom: 2 };
const ORIGIN = { left: 100, top: 50 };

/** 由内容坐标和 viewport 计算 client 矩形，模拟真实浏览器测量 */
function toClientRect(x: number, y: number, width: number, height: number): RectLike {
  return {
    left: ORIGIN.left + VIEWPORT.x + x * VIEWPORT.zoom,
    top: ORIGIN.top + VIEWPORT.y + y * VIEWPORT.zoom,
    width: width * VIEWPORT.zoom,
    height: height * VIEWPORT.zoom,
  };
}

function createRoot(html: string): HTMLElement {
  const root = document.createElement("div");
  root.innerHTML = html;
  document.body.appendChild(root);
  return root;
}

function createMeasurer(
  root: HTMLElement,
  entries: Array<[string, RectLike]>,
): (element: Element) => RectLike {
  const rects = new Map<Element, RectLike>([
    [root, { left: ORIGIN.left, top: ORIGIN.top, width: 1200, height: 800 }],
  ]);
  for (const [selector, rect] of entries) {
    const element = root.querySelector(selector);
    if (!element) throw new Error(`测试 DOM 缺少 ${selector}`);
    rects.set(element, rect);
  }
  return (element) => rects.get(element) ?? { left: 0, top: 0, width: 0, height: 0 };
}

afterEach(() => {
  document.body.innerHTML = "";
});
describe("extractCanvasGeometry", () => {
  it("按显式 viewport 反解节点 border-box 到内容坐标", () => {
    const root = createRoot(`
      <div class="st__viewport">
        <div data-node-id="a"></div>
        <div data-node-id="b"></div>
      </div>
    `);
    const measure = createMeasurer(root, [
      ['[data-node-id="a"]', toClientRect(12, 30, 100, 40)],
      ['[data-node-id="b"]', toClientRect(300, 200, 100, 40)],
    ]);

    const geometry = extractCanvasGeometry(root, {
      viewport: VIEWPORT,
      getBoundingClientRect: measure,
    });

    expect(geometry.nodes).toEqual([
      { id: "a", x: 12, y: 30, width: 100, height: 40 },
      { id: "b", x: 300, y: 200, width: 100, height: 40 },
    ]);
    expect(geometry.edges).toEqual([]);
    expect(geometry.routes).toEqual([]);
    expect(geometry.strokeWidths).toEqual({});
  });

  it("未提供 viewport 时从 viewport 元素 transform 反解", () => {
    const root = createRoot(`
      <div class="st__viewport" style="transform: matrix(2, 0, 0, 2, 40, -25)">
        <div data-node-id="a"></div>
        <div data-node-id="b"></div>
      </div>
    `);
    const measure = createMeasurer(root, [
      ['[data-node-id="a"]', toClientRect(12, 30, 100, 40)],
      ['[data-node-id="b"]', toClientRect(300, 200, 100, 40)],
    ]);

    const geometry = extractCanvasGeometry(root, { getBoundingClientRect: measure });

    expect(geometry.nodes).toEqual([
      { id: "a", x: 12, y: 30, width: 100, height: 40 },
      { id: "b", x: 300, y: 200, width: 100, height: 40 },
    ]);
  });

  it("提取边路径、端点与计算描边宽度，并支持自定义节点选择器", () => {
    const root = createRoot(`
      <div class="st__viewport">
        <div class="canvas-node" data-node-id="a"></div>
        <div class="canvas-node" data-node-id="b"></div>
        <svg>
          <g data-edge-id="edge-1" data-edge-source="a" data-edge-target="b">
            <path d="M100 20L 300 20" style="stroke-width: 1.5"></path>
          </g>
        </svg>
      </div>
    `);
    const measure = createMeasurer(root, [
      ['[data-node-id="a"]', { left: 0, top: 0, width: 100, height: 40 }],
      ['[data-node-id="b"]', { left: 300, top: 0, width: 100, height: 40 }],
    ]);

    const geometry = extractCanvasGeometry(root, {
      nodeSelector: ".canvas-node",
      viewport: { x: 0, y: 0, zoom: 1 },
      getBoundingClientRect: measure,
    });

    expect(geometry.edges).toEqual([{ id: "edge-1", source: "a", target: "b" }]);
    expect(geometry.routes).toEqual([
      {
        id: "edge-1",
        points: [
          { x: 100, y: 20 },
          { x: 300, y: 20 },
        ],
      },
    ]);
    expect(geometry.strokeWidths).toEqual({ "edge-1": 1.5 });
  });

  it("边 id 无法反解端点时明确报错", () => {
    const root = createRoot(`
      <div class="st__viewport">
        <div data-node-id="a"></div>
        <div data-node-id="b"></div>
        <g data-edge-id="c->d"><path d="M0 0L10 0"></path></g>
      </div>
    `);
    const measure = createMeasurer(root, [
      ['[data-node-id="a"]', { left: 0, top: 0, width: 100, height: 40 }],
      ['[data-node-id="b"]', { left: 300, top: 0, width: 100, height: 40 }],
    ]);

    expect(() =>
      extractCanvasGeometry(root, {
        viewport: { x: 0, y: 0, zoom: 1 },
        getBoundingClientRect: measure,
      }),
    ).toThrow(/无法从边 id/);
  });

  it("提取结果直接接入 validateOrthogonalLayout", () => {
    const route = [
      { x: 100, y: 20 },
      { x: 200, y: 20 },
      { x: 200, y: 220 },
      { x: 300, y: 220 },
    ];
    const d = getRoundedPath(route, 5);
    expect(d).toBe("M100 20L 195,20Q 200,20 200,25L 200,215Q 200,220 205,220L300 220");

    const root = createRoot(`
      <div class="st__viewport">
        <div data-node-id="a"></div>
        <div data-node-id="b"></div>
        <svg>
          <g data-edge-id="a->b"><path d="${d}"></path></g>
        </svg>
      </div>
    `);
    const measure = createMeasurer(root, [
      ['[data-node-id="a"]', toClientRect(0, 0, 100, 40)],
      ['[data-node-id="b"]', toClientRect(300, 200, 100, 40)],
    ]);

    const geometry = extractCanvasGeometry(root, {
      viewport: VIEWPORT,
      getBoundingClientRect: measure,
    });

    expect(geometry.routes[0].points).toEqual([
      { x: 100, y: 20 },
      { x: 195, y: 20 },
      { x: 200, y: 20 },
      { x: 200, y: 25 },
      { x: 200, y: 215 },
      { x: 200, y: 220 },
      { x: 205, y: 220 },
      { x: 300, y: 220 },
    ]);

    const result = validateOrthogonalLayout(geometry.nodes, geometry.edges, geometry.routes, {
      direction: "LR",
    });
    expect(result.violations).toEqual([]);
    expect(result.ok).toBe(true);
    expect(result.metrics.crossings).toBe(0);
    expect(result.metrics.bends).toBe(2);
  });
});
