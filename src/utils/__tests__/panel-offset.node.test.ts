import { describe, expect, it } from "vite-plus/test";
import { resolvePanelOffsetStyle } from "../panel-offset.ts";

describe("panel-offset", () => {
  it("offsetX/offsetY 写入对应停靠边的距离，缺省为 16px", () => {
    expect(resolvePanelOffsetStyle("top-left", 10, 20)).toEqual({ left: "10px", top: "20px" });
    expect(resolvePanelOffsetStyle("top-right", 10, 20)).toEqual({ right: "10px", top: "20px" });
    expect(resolvePanelOffsetStyle("bottom-left", 10, 20)).toEqual({
      left: "10px",
      bottom: "20px",
    });
    expect(resolvePanelOffsetStyle("bottom-right")).toEqual({
      right: "16px",
      bottom: "16px",
    });
  });

  it("非法值回退默认 16，负值钳到 0，position=none 不生成样式", () => {
    expect(resolvePanelOffsetStyle("bottom-right", Number.NaN, 20)).toEqual({
      right: "16px",
      bottom: "20px",
    });
    expect(resolvePanelOffsetStyle("bottom-left", -10, Number.POSITIVE_INFINITY)).toEqual({
      left: "0px",
      bottom: "16px",
    });
    expect(resolvePanelOffsetStyle("none", 10, 20)).toBeUndefined();
  });
});
