import { createRef } from "react";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";
import StDag from "../StDag.tsx";
import StDagProvider from "../StDagProvider.tsx";
import useNodes from "../../hooks/useNodes.ts";
import useViewport from "../../hooks/useViewport.ts";
import type { StDagHandle } from "../../types/canvas.ts";
import type { LayoutInput, LayoutResult } from "../../types/layout.ts";
import type { Edge, Node, PlanarityChecker } from "../../types/st.ts";

const alwaysPlanar: PlanarityChecker = { test: () => ({ planar: true }) };

const nodes: Node[] = [
  { id: "s", width: 100, height: 40, data: { label: "起点" } },
  { id: "a", width: 100, height: 40, data: { label: "中间" } },
  { id: "t", width: 100, height: 40, data: { label: "终点" } },
];

const edges: Edge[] = [
  { source: "s", target: "a" },
  { source: "a", target: "t" },
];

function makeEngine() {
  return vi.fn((input: LayoutInput): LayoutResult => ({
    positions: new Map(input.nodes.map((node, index) => [node.id, { x: index * 200, y: 0 }])),
    routes: new Map(
      input.edges.map((edge) => [
        edge.id ?? `${edge.source}->${edge.target}`,
        [
          { x: 100, y: 20 },
          { x: 200, y: 20 },
        ],
      ]),
    ),
    status: { certified: true },
  }));
}

function NodesProbe({ onRender }: { onRender?: () => void }) {
  onRender?.();
  const allNodes = useNodes();
  return <output data-testid="nodes-probe">{allNodes.map((node) => node.id).join(",")}</output>;
}

function ViewportProbe() {
  const viewport = useViewport();
  return <output data-testid="viewport-probe">{viewport.zoom}</output>;
}

describe("StDagProvider 四层状态与 StoreUpdater", () => {
  it("外部 StDagProvider 首次挂载由 StoreUpdater 播种 defaultNodes/defaultEdges，Wrapper 不重复创建 Provider", async () => {
    render(
      <StDagProvider>
        <StDag
          defaultNodes={nodes}
          defaultEdges={edges}
          layoutEngine={makeEngine()}
          planarity={alwaysPlanar}
          width={800}
          height={400}
        />
        <NodesProbe />
      </StDagProvider>,
    );

    await waitFor(() => expect(screen.getByTestId("nodes-probe").textContent).toBe("s,a,t"));
    // 若内部重复创建 Provider，外层探针读不到画布状态
    await waitFor(() => expect(document.querySelectorAll(".st-dag .st__zoom")).toHaveLength(1));
    expect(screen.getByTestId("nodes-probe").textContent).toBe("s,a,t");
  });

  it("StoreUpdater 同步受控图与布局配置，回调始终使用最新 props", async () => {
    const engine = makeEngine();
    const ref = createRef<StDagHandle>();
    const firstSelection = vi.fn();
    const latestSelection = vi.fn();
    const { rerender } = render(
      <StDag
        ref={ref}
        nodes={nodes}
        edges={edges}
        layoutEngine={engine}
        planarity={alwaysPlanar}
        width={800}
        height={400}
        onSelectionChange={firstSelection}
      />,
    );
    await waitFor(() => expect(ref.current?.getLayoutStatus()?.certified).toBe(true));

    const nextNodes: Node[] = [
      { id: "s", width: 100, height: 40 },
      { id: "b", width: 100, height: 40 },
      { id: "t", width: 100, height: 40 },
    ];
    const nextEdges: Edge[] = [
      { source: "s", target: "b" },
      { source: "b", target: "t" },
    ];
    rerender(
      <StDag
        ref={ref}
        nodes={nextNodes}
        edges={nextEdges}
        layoutEngine={engine}
        planarity={alwaysPlanar}
        width={800}
        height={400}
        direction="TB"
        minZoom={0.8}
        onSelectionChange={latestSelection}
      />,
    );

    await waitFor(() => expect(engine.mock.calls.at(-1)?.[0].options.direction).toBe("TB"));
    expect(ref.current?.getGraph().nodes.map((node) => node.id)).toEqual(["s", "b", "t"]);
    expect(engine.mock.calls.at(-1)?.[0].nodes.map((node) => node.id)).toEqual(["s", "b", "t"]);

    act(() => {
      ref.current?.selectNode("b");
    });
    expect(latestSelection).toHaveBeenCalledWith("b");
    expect(firstSelection).not.toHaveBeenCalled();

    act(() => {
      for (let index = 0; index < 30; index++) ref.current?.zoomOut();
    });
    expect(ref.current?.getViewport().zoom).toBe(0.8);
  });

  it("高频视口变化只更新 Reactive 层，不重渲染只消费 Data 层的组件", async () => {
    const ref = createRef<StDagHandle>();
    const onNodesRender = vi.fn();
    render(
      <StDag
        ref={ref}
        nodes={nodes}
        edges={edges}
        layoutEngine={makeEngine()}
        planarity={alwaysPlanar}
        width={800}
        height={400}
      >
        <NodesProbe onRender={onNodesRender} />
        <ViewportProbe />
      </StDag>,
    );
    await waitFor(() => expect(ref.current?.getLayoutStatus()?.certified).toBe(true));
    const rendersBefore = onNodesRender.mock.calls.length;

    act(() => {
      ref.current?.zoomIn();
    });
    await waitFor(() =>
      expect(Number(screen.getByTestId("viewport-probe").textContent)).toBeGreaterThan(1),
    );
    expect(onNodesRender.mock.calls.length).toBe(rendersBefore);

    fireEvent.pointerDown(document.querySelector(".st__pane")!, {
      pointerId: 1,
      button: 0,
      clientX: 10,
      clientY: 10,
    });
    expect(document.querySelector(".st-dag")?.getAttribute("data-panning")).toBe("true");
    fireEvent.pointerUp(document.querySelector(".st__pane")!, { pointerId: 1 });
    expect(document.querySelector(".st-dag")?.getAttribute("data-panning")).toBe("false");
    expect(onNodesRender.mock.calls.length).toBe(rendersBefore);
  });

  it("外部 Provider 内 StDag 卸载后重新挂载，重置并播种新的默认图", async () => {
    const nextNodes: Node[] = [{ id: "only", width: 100, height: 40 }];
    const renderScene = (version: "a" | "b") => (
      <StDagProvider>
        {version === "a" ? (
          <StDag
            key="a"
            defaultNodes={nodes}
            defaultEdges={edges}
            layoutEngine={makeEngine()}
            planarity={alwaysPlanar}
            width={800}
            height={400}
          />
        ) : (
          <StDag
            key="b"
            defaultNodes={nextNodes}
            defaultEdges={[]}
            layoutEngine={makeEngine()}
            planarity={alwaysPlanar}
            width={800}
            height={400}
          />
        )}
        <NodesProbe />
      </StDagProvider>
    );

    const { rerender } = render(renderScene("a"));
    await waitFor(() => expect(screen.getByTestId("nodes-probe").textContent).toBe("s,a,t"));
    expect(document.querySelector('[data-node-id="a"]')).toBeTruthy();

    rerender(renderScene("b"));
    await waitFor(() => expect(screen.getByTestId("nodes-probe").textContent).toBe("only"));
    expect(document.querySelector('[data-node-id="a"]')).toBeNull();
    expect(document.querySelector('[data-node-id="only"]')).toBeTruthy();
  });
});
