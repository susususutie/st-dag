import { act, renderHook } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";
import type { Edge, Node } from "../../types/st.ts";
import useStDagState from "../useStDagState.ts";

const nodes: Node[] = [
  { id: "s", data: {}, width: 80, height: 40 },
  { id: "t", data: {}, width: 80, height: 40 },
];
const edges: Edge[] = [{ source: "s", target: "t" }];

describe("useStDagState", () => {
  it("用初始 nodes/edges 建立受控图状态，setGraph 校验后同步完整快照", () => {
    const { result } = renderHook(() => useStDagState({ nodes, edges }));
    expect(result.current.nodes).toBe(nodes);
    expect(result.current.edges).toBe(edges);
    expect(Object.keys(result.current).sort()).toEqual([
      "edges",
      "nodes",
      "removeNodes",
      "setGraph",
      "updateNode",
    ]);

    const middle = { id: "x", data: {}, width: 80, height: 40 };
    act(() => {
      result.current.setGraph({
        nodes: [nodes[0], middle, nodes[1]],
        edges: [
          { source: "s", target: "x" },
          { source: "x", target: "t" },
        ],
      });
    });
    expect(result.current.nodes).toEqual([nodes[0], middle, nodes[1]]);
    expect(result.current.edges).toEqual([
      { source: "s", target: "x" },
      { source: "x", target: "t" },
    ]);
  });

  it("updateNode 更新节点数据并校验，removeNodes 按删除语义重连剩余图", () => {
    const chainNodes: Node[] = ["s", "a", "t"].map((id) => ({
      id,
      data: { label: id },
      width: 80,
      height: 40,
    }));
    const chainEdges: Edge[] = [
      { source: "s", target: "a" },
      { source: "a", target: "t" },
    ];
    const { result } = renderHook(() => useStDagState({ nodes: chainNodes, edges: chainEdges }));

    act(() => {
      result.current.updateNode("a", { data: { label: "updated" } });
    });
    expect(result.current.nodes.find((node) => node.id === "a")?.data).toEqual({
      label: "updated",
    });
    expect(() =>
      act(() => {
        result.current.updateNode("missing", { data: {} });
      }),
    ).toThrow(/找不到节点/);

    act(() => {
      result.current.removeNodes(["a"]);
    });
    expect(result.current.nodes.map((node) => node.id)).toEqual(["s", "t"]);
    expect(result.current.edges).toEqual([{ source: "s", target: "t" }]);
    expect(() =>
      act(() => {
        result.current.removeNodes(["s"]);
      }),
    ).toThrow(/source/);
  });

  it("拒绝删除或替换 source/target，以及非法结构更新", () => {
    const { result } = renderHook(() => useStDagState({ nodes, edges }));
    expect(() =>
      act(() => {
        result.current.setGraph({ nodes: [nodes[1]], edges: [] });
      }),
    ).toThrow(/source|target/);
    expect(result.current.nodes).toBe(nodes);

    expect(() =>
      act(() => {
        result.current.setGraph({
          nodes: [...nodes, { id: "x", data: {}, width: 80, height: 40 }],
          edges: [...edges, { source: "t", target: "x" }, { source: "x", target: "s" }],
        });
      }),
    ).toThrow(/非法图更新/);
    expect(result.current.nodes).toBe(nodes);
    expect(result.current.edges).toBe(edges);
  });

  it("setGraph 支持对象与函数式更新，缺省初始值为空图", () => {
    const { result } = renderHook(() => useStDagState());
    expect(result.current.nodes).toEqual([]);
    expect(result.current.edges).toEqual([]);

    act(() => {
      result.current.setGraph({ nodes, edges });
    });
    expect(result.current.nodes).toBe(nodes);
    expect(result.current.edges).toBe(edges);

    const nextNodes = nodes.map((node) =>
      node.id === "s" ? { ...node, data: { label: "start" } } : node,
    );
    act(() => {
      result.current.setGraph((previous) => ({
        nodes: nextNodes,
        edges: previous.edges,
      }));
    });
    expect(result.current.nodes).toBe(nextNodes);
    expect(result.current.edges).toBe(edges);
  });
});
