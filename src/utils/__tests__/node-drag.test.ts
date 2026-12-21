import { describe, expect, it } from "vite-plus/test";
import { ST_DAG_NODE_DRAG_MIME, getNodeDragId, isNodeDrag } from "../node-drag.ts";
import { FakeDataTransfer } from "./drag-fixture.ts";

describe("node-drag payload 助手", () => {
  it("识别自定义 MIME 并读取节点 id", () => {
    const dataTransfer = new FakeDataTransfer();
    dataTransfer.setData(ST_DAG_NODE_DRAG_MIME, "node-a");

    expect(isNodeDrag(dataTransfer as unknown as DataTransfer)).toBe(true);
    expect(getNodeDragId(dataTransfer as unknown as DataTransfer)).toBe("node-a");
  });

  it("忽略普通文本拖拽与空 dataTransfer", () => {
    const dataTransfer = new FakeDataTransfer();
    dataTransfer.setData("text/plain", "node-a");

    expect(isNodeDrag(dataTransfer as unknown as DataTransfer)).toBe(false);
    expect(getNodeDragId(dataTransfer as unknown as DataTransfer)).toBeNull();
    expect(isNodeDrag(null)).toBe(false);
    expect(getNodeDragId(null)).toBeNull();
  });

  it("空字符串 payload 不视为节点 id", () => {
    const dataTransfer = new FakeDataTransfer();
    dataTransfer.setData(ST_DAG_NODE_DRAG_MIME, "");

    expect(isNodeDrag(dataTransfer as unknown as DataTransfer)).toBe(true);
    expect(getNodeDragId(dataTransfer as unknown as DataTransfer)).toBeNull();
  });
});
