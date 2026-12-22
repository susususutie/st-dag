import { describe, expect, it } from "vite-plus/test";
import { isValidColor, palette, statusColorMap } from "../color.ts";

describe("isValidColor", () => {
  it("接受 hex / 函数色 / 命名色", () => {
    for (const value of [
      "#abc",
      "#abcd",
      "#aabbcc",
      "#aabbccdd",
      "rgb(0,0,0)",
      "rgba(0, 0, 0, 0.5)",
      "hsl(0 0% 0%)",
      "hsla(0, 0%, 0%, 0.5)",
      "hwb(0 0% 0%)",
      "lab(50% 40 59.5)",
      "lch(50% 64 270)",
      "oklab(0.6 0.1 0.1)",
      "oklch(0.6 0.15 30)",
      "color(display-p3 1 0 0)",
      "red",
      "ReBeCcAPuRpLe",
      "transparent",
      "currentColor",
      "  #fff  ",
    ]) {
      expect(isValidColor(value), value).toBe(true);
    }
  });

  it("拒绝空值/非法值", () => {
    for (const value of ["", "   ", "#12", "#gggggg", "not-a-color", "123", "red;"]) {
      expect(isValidColor(value), value).toBe(false);
    }
  });
});

describe("palette / statusColorMap", () => {
  it("状态色映射覆盖内置状态且值来自调色板", () => {
    expect(statusColorMap).toEqual({
      primary: palette.colorPrimary,
      success: palette.colorSuccess,
      error: palette.colorError,
      warning: palette.colorWarning,
      processing: palette.colorInfo,
      default: palette.colorTextPlaceholder,
    });
  });
});
