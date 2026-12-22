import { describe, expect, it } from "vite-plus/test";
import { getRoundedPath } from "../paths.ts";

describe("getRoundedPath", () => {
  it("空输入与单点", () => {
    expect(getRoundedPath([])).toBe("");
    expect(getRoundedPath([{ x: 10, y: 20 }])).toBe("M10 20");
  });

  it("两点直线只输出 M/L", () => {
    expect(
      getRoundedPath([
        { x: 0, y: 0 },
        { x: 100, y: 0 },
      ]),
    ).toBe("M0 0L100 0");
  });

  it("正交折点输出圆角 Q", () => {
    const d = getRoundedPath(
      [
        { x: 0, y: 0 },
        { x: 50, y: 0 },
        { x: 50, y: 50 },
      ],
      5,
    );
    expect(d).toContain("Q 50,0 50,5");
    expect(d.startsWith("M0 0")).toBe(true);
    expect(d.endsWith("L50 50")).toBe(true);
  });

  it("过滤连续重复点，避免零长度段", () => {
    const d = getRoundedPath([
      { x: 0, y: 0 },
      { x: 0, y: 0 },
      { x: 10, y: 0 },
      { x: 10, y: 0 },
      { x: 10, y: 10 },
    ]);
    expect(d).toBe(
      getRoundedPath([
        { x: 0, y: 0 },
        { x: 10, y: 0 },
        { x: 10, y: 10 },
      ]),
    );
  });

  it("共线点走直线（不产生 NaN）", () => {
    const d = getRoundedPath([
      { x: 0, y: 0 },
      { x: 10, y: 0 },
      { x: 20, y: 0 },
    ]);
    expect(d).toBe("M0 0L10 0L20 0");
    expect(d).not.toContain("NaN");
  });

  it("圆角半径被短边夹紧", () => {
    const d = getRoundedPath(
      [
        { x: 0, y: 0 },
        { x: 4, y: 0 },
        { x: 4, y: 100 },
      ],
      999,
    );
    // 短边只有 4，bendSize 应被夹到 2
    expect(d).toContain("L 2,0Q 4,0 4,2");
    expect(d).not.toContain("NaN");
  });
});
