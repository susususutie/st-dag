import { describe, expect, it } from "vite-plus/test";
import { getNodesBounds } from "../nodes.ts";

describe("getNodesBounds", () => {
  it("按 measured 优先计算包围盒", () => {
    const bounds = getNodesBounds([
      {
        position: { x: 10, y: 20 },
        width: 100,
        height: 40,
        measured: { width: 120, height: 50 },
      },
      { position: { x: 200, y: 30 }, width: 80, height: 40, measured: undefined },
    ]);
    expect(bounds).toEqual({ x: 10, y: 20, width: 270, height: 50 });
  });

  it("0×0 节点是合法尺寸，按点参与包围盒", () => {
    expect(
      getNodesBounds([
        { position: { x: 0, y: 0 }, width: 100, height: 40 },
        { position: { x: 50, y: 10 }, width: 0, height: 0 },
      ]),
    ).toEqual({ x: 0, y: 0, width: 100, height: 40 });
    expect(getNodesBounds([{ position: { x: 100, y: 80 }, width: 0, height: 0 }])).toEqual({
      x: 100,
      y: 80,
      width: 0,
      height: 0,
    });
    expect(
      getNodesBounds([
        { position: { x: 0, y: 0 }, width: 100, height: 40 },
        { position: { x: 200, y: 80 }, width: 0, height: 0 },
      ]),
    ).toEqual({ x: 0, y: 0, width: 200, height: 80 });
  });

  it("缺少可解析尺寸或尺寸非法时返回 null", () => {
    expect(
      getNodesBounds([{ position: { x: 0, y: 0 }, width: undefined, height: undefined }]),
    ).toBeNull();
    expect(
      getNodesBounds([
        { position: { x: 0, y: 0 }, width: 100, height: 40 },
        { position: { x: 200, y: 0 }, width: -1, height: 40 },
      ]),
    ).toBeNull();
    expect(getNodesBounds([])).toBeNull();
  });
});
