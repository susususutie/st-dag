import { describe, expect, it } from "vite-plus/test";
import { findEdgeIdAt } from "../edge-hit.ts";

function fakeTarget(edgeId: string | null): EventTarget {
  const edge =
    edgeId === null
      ? null
      : {
          getAttribute: (name: string) => (name === "data-edge-id" ? edgeId : null),
        };
  return {
    closest: (selector: string) => (selector === "[data-edge-id]" ? edge : null),
  } as unknown as EventTarget;
}

describe("findEdgeIdAt", () => {
  it("空目标或无 closest 能力时返回 null", () => {
    expect(findEdgeIdAt(null)).toBeNull();
    expect(findEdgeIdAt({} as EventTarget)).toBeNull();
  });

  it("未命中边或 id 为空时返回 null", () => {
    expect(findEdgeIdAt(fakeTarget(null))).toBeNull();
    expect(findEdgeIdAt(fakeTarget(""))).toBeNull();
  });

  it("命中带 data-edge-id 的元素时返回边 id", () => {
    expect(findEdgeIdAt(fakeTarget("a->b"))).toBe("a->b");
  });
});
