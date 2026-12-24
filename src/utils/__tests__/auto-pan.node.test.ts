import { describe, expect, it } from "vite-plus/test";
import {
  AUTO_PAN_BOUNDS_MARGIN,
  AUTO_PAN_EDGE_THRESHOLD,
  clampAutoPanViewport,
  DEFAULT_AUTO_PAN_SPEED,
  getAutoPanVelocity,
  resolveAutoPanSpeed,
  type AutoPanBounds,
} from "../auto-pan.ts";

const bounds = { width: 400, height: 300 };

describe("getAutoPanVelocity", () => {
  it("画布内部返回零速度", () => {
    expect(getAutoPanVelocity({ x: 200, y: 150 }, bounds, 900)).toEqual({ x: 0, y: 0 });
    expect(getAutoPanVelocity({ x: 32, y: 32 }, bounds, 900)).toEqual({ x: 0, y: 0 });
  });

  it("四边方向与速度随压入深度线性增长", () => {
    const band = AUTO_PAN_EDGE_THRESHOLD;
    expect(getAutoPanVelocity({ x: 0, y: 150 }, bounds, 900).x).toBe(900);
    expect(getAutoPanVelocity({ x: band / 2, y: 150 }, bounds, 900).x).toBe(450);
    expect(getAutoPanVelocity({ x: 400, y: 150 }, bounds, 900).x).toBe(-900);
    expect(getAutoPanVelocity({ x: 400 - band / 2, y: 150 }, bounds, 900).x).toBe(-450);
    expect(getAutoPanVelocity({ x: 200, y: 0 }, bounds, 900).y).toBe(900);
    expect(getAutoPanVelocity({ x: 200, y: 300 }, bounds, 900).y).toBe(-900);
  });

  it("指针超出画布时保持最大速度", () => {
    expect(getAutoPanVelocity({ x: -120, y: 150 }, bounds, 900)).toEqual({ x: 900, y: 0 });
    expect(getAutoPanVelocity({ x: 520, y: 150 }, bounds, 900)).toEqual({ x: -900, y: 0 });
    expect(getAutoPanVelocity({ x: 200, y: -80 }, bounds, 900)).toEqual({ x: 0, y: 900 });
    expect(getAutoPanVelocity({ x: 200, y: 450 }, bounds, 900)).toEqual({ x: 0, y: -900 });
  });

  it("角落同时触发两轴时合成速度不超过上限", () => {
    const velocity = getAutoPanVelocity({ x: 400, y: 300 }, bounds, 900);
    expect(velocity.x).toBeLessThan(0);
    expect(velocity.y).toBeLessThan(0);
    expect(Math.hypot(velocity.x, velocity.y)).toBeCloseTo(900, 6);
  });

  it("小容器边带不重叠、方向不跳变", () => {
    const small = { width: 40, height: 40 };
    expect(getAutoPanVelocity({ x: 10, y: 20 }, small, 900)).toEqual({ x: 450, y: 0 });
    expect(getAutoPanVelocity({ x: 30, y: 20 }, small, 900)).toEqual({ x: -450, y: 0 });
    expect(getAutoPanVelocity({ x: 20, y: 20 }, small, 900)).toEqual({ x: 0, y: 0 });
  });

  it("速度或尺寸无效时不移动", () => {
    expect(getAutoPanVelocity({ x: 0, y: 150 }, bounds, 0)).toEqual({ x: 0, y: 0 });
    expect(getAutoPanVelocity({ x: 0, y: 150 }, bounds, -10)).toEqual({ x: 0, y: 0 });
    expect(getAutoPanVelocity({ x: 0, y: 0 }, { width: 0, height: 0 }, 900)).toEqual({
      x: 0,
      y: 0,
    });
  });
});

describe("resolveAutoPanSpeed", () => {
  it("仅控制速度：未配置或非法值回退默认值", () => {
    expect(resolveAutoPanSpeed(undefined)).toBe(DEFAULT_AUTO_PAN_SPEED);
    expect(resolveAutoPanSpeed(240)).toBe(240);
    expect(resolveAutoPanSpeed(0)).toBe(DEFAULT_AUTO_PAN_SPEED);
    expect(resolveAutoPanSpeed(-1)).toBe(DEFAULT_AUTO_PAN_SPEED);
    expect(resolveAutoPanSpeed(Number.NaN)).toBe(DEFAULT_AUTO_PAN_SPEED);
    expect(resolveAutoPanSpeed(Number.POSITIVE_INFINITY)).toBe(DEFAULT_AUTO_PAN_SPEED);
  });
});

describe("clampAutoPanViewport", () => {
  const canvas = { width: 480, height: 360 };
  const wideBounds: AutoPanBounds = { minX: 0, minY: 0, maxX: 1200, maxY: 40 };

  it("到达内容包围盒边界时停在余量位置", () => {
    // 右侧：内容右缘停在距画布右边 margin 处
    expect(clampAutoPanViewport({ x: 0, y: 0 }, { x: -2000, y: 0 }, wideBounds, 1, canvas)).toEqual(
      { x: 480 - AUTO_PAN_BOUNDS_MARGIN - 1200, y: 0 },
    );
    // 左侧
    expect(clampAutoPanViewport({ x: 0, y: 0 }, { x: 2000, y: 0 }, wideBounds, 1, canvas)).toEqual({
      x: AUTO_PAN_BOUNDS_MARGIN,
      y: 0,
    });
    // 跨过边界时只移动到边界，不跳回也不越过
    expect(
      clampAutoPanViewport({ x: -700, y: 0 }, { x: -300, y: 0 }, wideBounds, 1, canvas).x,
    ).toBe(480 - AUTO_PAN_BOUNDS_MARGIN - 1200);
  });

  it("各方向独立截断：某方向已到边界时另一方向仍可移动", () => {
    // 内容高度 40，下边缘已在余量内：向下露出内容的方向停止，向上仍可移动
    expect(
      clampAutoPanViewport({ x: 0, y: 0 }, { x: -100, y: 100 }, wideBounds, 1, canvas),
    ).toEqual({ x: -100, y: AUTO_PAN_BOUNDS_MARGIN });
    expect(clampAutoPanViewport({ x: 0, y: 0 }, { x: 0, y: -100 }, wideBounds, 1, canvas)).toEqual({
      x: 0,
      y: 0,
    });
    const tallBounds: AutoPanBounds = { minX: 0, minY: 0, maxX: 1200, maxY: 600 };
    expect(clampAutoPanViewport({ x: 0, y: 0 }, { x: 0, y: 2000 }, tallBounds, 1, canvas).y).toBe(
      AUTO_PAN_BOUNDS_MARGIN,
    );
    expect(clampAutoPanViewport({ x: 0, y: 0 }, { x: 0, y: -2000 }, tallBounds, 1, canvas).y).toBe(
      360 - AUTO_PAN_BOUNDS_MARGIN - 600,
    );
  });

  it("已在边界外时不强制拉回，只禁止继续向外移动", () => {
    const lower = 480 - AUTO_PAN_BOUNDS_MARGIN - 1200;
    const outside = { x: lower - 80, y: 0 };
    expect(clampAutoPanViewport(outside, { x: -100, y: 0 }, wideBounds, 1, canvas).x).toBe(
      outside.x,
    );
    expect(clampAutoPanViewport(outside, { x: 100, y: 0 }, wideBounds, 1, canvas).x).toBe(
      outside.x + 100,
    );
  });

  it("缩放影响可平移范围，无效参数不移动", () => {
    expect(
      clampAutoPanViewport({ x: 0, y: 0 }, { x: -1000, y: 0 }, wideBounds, 0.5, canvas).x,
    ).toBe(480 - AUTO_PAN_BOUNDS_MARGIN - 600);
    expect(
      clampAutoPanViewport({ x: 10, y: 20 }, { x: 100, y: 100 }, wideBounds, 0, canvas),
    ).toEqual({
      x: 10,
      y: 20,
    });
  });
});
