import { describe, expect, it } from "vite-plus/test";
import { getSourcePoint, getTargetPoint } from "../layout/points.ts";

const pos = { x: 10, y: 20 };
const size = { width: 100, height: 40 };

describe("layout points", () => {
  it("horizontal：source 取右中点，target 取左中点", () => {
    expect(getSourcePoint("horizontal", pos, size)).toEqual({ x: 110, y: 40 });
    expect(getTargetPoint("horizontal", pos, size)).toEqual({ x: 10, y: 40 });
  });

  it("vertical：source 取下中点，target 取上中点", () => {
    expect(getSourcePoint("vertical", pos, size)).toEqual({ x: 60, y: 60 });
    expect(getTargetPoint("vertical", pos, size)).toEqual({ x: 60, y: 20 });
  });
});
