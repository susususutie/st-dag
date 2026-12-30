import { createRef } from "react";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";
import type { LayoutInput, LayoutResult, LayoutStatus } from "../../types/layout.ts";
import type { PlanarityChecker, Edge, Node } from "../../types/st.ts";
import { findEdgeIdAt } from "../../utils/edge-hit.ts";
import StDag from "../StDag.tsx";
import useStDagState from "../../hooks/useStDagState.ts";
import type { BeforeDeleteParams, EditResult, NodeProps, StDagHandle } from "../../types/canvas.ts";

const alwaysPlanar: PlanarityChecker = { test: () => ({ planar: true }) };

function makeEngine(status: LayoutStatus = { certified: true }) {
  return vi.fn((input: LayoutInput): LayoutResult => {
    const positions = new Map(
      input.nodes.map((node, index) => [node.id, { x: index * 200, y: 0 }]),
    );
    const routes = new Map(
      input.edges.map((edge) => [
        edge.id ?? `${edge.source}->${edge.target}`,
        [
          { x: 0, y: 20 },
          { x: 100, y: 20 },
        ],
      ]),
    );
    return { positions, routes, status };
  });
}

const nodes: Node[] = [
  { id: "s", type: "start", data: { label: "起点" }, width: 100, height: 40 },
  { id: "a", data: { label: "中间" }, width: 100, height: 40 },
  { id: "t", data: {}, width: 100, height: 40 },
];

const edges: Edge[] = [
  { id: "s->a", source: "s", target: "a" },
  { source: "a", target: "t" },
];

describe("StDag 渲染", () => {
  it("渲染注册/兜底节点与正交边，并上报认证状态", async () => {
    const engine = makeEngine();
    const onLayoutStatus = vi.fn();
    const { container } = render(
      <StDag
        nodes={nodes}
        edges={edges}
        nodeTypes={{ start: ({ data }) => <span>自定义 {String(data.label)}</span> }}
        edgeStates={{ "a->t": "success" }}
        layoutEngine={engine}
        planarity={alwaysPlanar}
        width={800}
        height={400}
        onLayoutStatus={onLayoutStatus}
      />,
    );

    await waitFor(() => expect(container.querySelector('[data-edge-id="a->t"]')).toBeTruthy());

    expect(container.querySelector('[data-edge-id="s->a"]')).toBeTruthy();
    expect(screen.getByText("自定义 起点")).toBeTruthy();
    expect(screen.getByText("中间")).toBeTruthy();
    expect(container.querySelector('[data-edge-id="s->a"] path')?.getAttribute("d")).toBeTruthy();
    expect(container.querySelector('[data-edge-id="a->t"]')?.getAttribute("data-edge-state")).toBe(
      "success",
    );
    await waitFor(() => expect(onLayoutStatus).toHaveBeenCalledWith({ certified: true }));
  });

  it("crossAlign / mainAlign 传入布局引擎，配置变化时重新布局", async () => {
    const engine = makeEngine();
    const { rerender } = render(
      <StDag
        nodes={nodes}
        edges={edges}
        layoutEngine={engine}
        planarity={alwaysPlanar}
        width={800}
        height={400}
        crossAlign="start"
        mainAlign="target"
      />,
    );

    await waitFor(() =>
      expect(engine.mock.calls.at(-1)?.[0].options).toMatchObject({
        crossAlign: "start",
        mainAlign: "target",
      }),
    );
    const calls = engine.mock.calls.length;

    rerender(
      <StDag
        nodes={nodes}
        edges={edges}
        layoutEngine={engine}
        planarity={alwaysPlanar}
        width={800}
        height={400}
        crossAlign="center"
        mainAlign="source"
      />,
    );

    await waitFor(() => expect(engine.mock.calls.length).toBeGreaterThan(calls));
    expect(engine.mock.calls.at(-1)?.[0].options).toMatchObject({
      crossAlign: "center",
      mainAlign: "source",
    });
  });

  it("interactive:false 节点不可点击、不可聚焦、不可选择", async () => {
    const ref = createRef<StDagHandle>();
    const onSelectionChange = vi.fn();
    const junctionNodes: Node[] = [
      { id: "s", data: {}, width: 100, height: 40 },
      { id: "j", data: {}, width: 1, height: 1, interactive: false },
      { id: "t", data: {}, width: 100, height: 40 },
    ];
    const { container } = render(
      <StDag
        ref={ref}
        nodes={junctionNodes}
        edges={[
          { source: "s", target: "j" },
          { source: "j", target: "t" },
        ]}
        layoutEngine={makeEngine()}
        planarity={alwaysPlanar}
        width={800}
        height={400}
        onSelectionChange={onSelectionChange}
      />,
    );

    await waitFor(() => expect(ref.current?.getLayoutStatus()?.certified).toBe(true));
    const junction = container.querySelector<HTMLElement>('[data-node-id="j"]');
    if (!junction) throw new Error("缺少节点 j");

    expect(junction.getAttribute("role")).toBeNull();
    expect(junction.getAttribute("tabindex")).toBeNull();
    expect(junction.getAttribute("aria-hidden")).toBe("true");
    expect(junction.getAttribute("data-interactive")).toBe("false");
    expect(junction.style.pointerEvents).toBe("none");

    fireEvent.click(junction);
    expect(onSelectionChange).not.toHaveBeenCalled();
    expect(ref.current?.selectNode("j")).toBe(false);
    expect(ref.current?.getNode("j")?.selected).toBe(false);
  });

  it("悬停边临时置顶，离开后恢复原绘制顺序", async () => {
    const { container } = render(
      <StDag
        nodes={nodes}
        edges={edges}
        layoutEngine={makeEngine()}
        planarity={alwaysPlanar}
        width={800}
        height={400}
      />,
    );

    await waitFor(() => expect(container.querySelector('[data-edge-id="s->a"]')).toBeTruthy());
    const edgeOrder = () =>
      Array.from(container.querySelectorAll("[data-edge-id]")).map((element) =>
        element.getAttribute("data-edge-id"),
      );
    const group = container.querySelector<SVGGElement>('[data-edge-id="s->a"]');
    const hit = group?.querySelector(".st__edge-interaction");
    if (!group || !hit) throw new Error("缺少 s->a 命中路径");

    expect(edgeOrder()).toEqual(["s->a", "a->t"]);

    fireEvent.pointerOver(hit);
    await waitFor(() => expect(edgeOrder()).toEqual(["a->t", "s->a"]));
    // 重排只移动 DOM 节点，不能重新挂载。
    expect(container.querySelector('[data-edge-id="s->a"]')).toBe(group);

    fireEvent.pointerOut(hit, { relatedTarget: screen.getByTestId("st-dag") });
    await waitFor(() => expect(edgeOrder()).toEqual(["s->a", "a->t"]));
  });

  it("点击节点切换选中状态，点击空白清除", async () => {
    const engine = makeEngine();
    const { container } = render(
      <StDag
        nodes={nodes}
        edges={edges}
        layoutEngine={engine}
        planarity={alwaysPlanar}
        width={800}
        height={400}
      />,
    );

    await waitFor(() => expect(container.querySelector('[data-edge-id="a->t"]')).toBeTruthy());
    const node = container.querySelector<HTMLElement>('[data-node-id="s"]');
    if (!node) throw new Error("缺少节点 s");

    fireEvent.click(node);
    await waitFor(() => expect(node.getAttribute("data-selected")).toBe("true"));

    fireEvent.click(container.querySelector(".st__pane")!);
    await waitFor(() => expect(node.getAttribute("data-selected")).toBe("false"));
  });

  it("fitView 按节点包围盒更新视口", async () => {
    const ref = createRef<StDagHandle>();
    render(
      <StDag
        ref={ref}
        nodes={nodes}
        edges={edges}
        layoutEngine={makeEngine()}
        planarity={alwaysPlanar}
        width={800}
        height={400}
      />,
    );

    await waitFor(() => expect(ref.current?.getLayoutStatus()?.certified).toBe(true));
    act(() => ref.current?.fitView());

    const viewport = ref.current?.getViewport();
    expect(viewport?.zoom).toBeCloseTo(1.472, 3);
    expect(viewport?.x).toBeCloseTo(32, 3);
    expect(viewport?.y).toBeCloseTo(170.56, 2);
  });

  it("fitView 开启时初始适配完成前隐藏视口内容，首次显示即为适配后视口", async () => {
    const ref = createRef<StDagHandle>();
    const props = {
      ref,
      nodes,
      edges,
      layoutEngine: makeEngine(),
      planarity: alwaysPlanar,
      fitView: true,
    };
    const { container, rerender } = render(<StDag {...props} />);
    await waitFor(() => expect(ref.current?.getLayoutStatus()?.certified).toBe(true));

    const viewport = container.querySelector<HTMLElement>(".st__viewport")!;
    // 未提供画布尺寸时 fit 尚无法计算，内容保持隐藏而不是先按默认视口露出
    expect(viewport.style.visibility).toBe("hidden");
    expect(ref.current?.getViewport()).toEqual({ x: 0, y: 0, zoom: 1 });

    rerender(<StDag {...props} width={800} height={400} />);
    await waitFor(() => expect(viewport.style.visibility).not.toBe("hidden"));
    expect(ref.current?.getViewport().zoom).toBeCloseTo(1.472, 3);
    expect(ref.current?.getViewport().x).toBeCloseTo(32, 3);
  });

  it("fitView 按 direction 解析四向 padding，并自动应用 prop 对象默认参数", async () => {
    const cases = [
      { direction: "LR", x: 100, y: 189.8, zoom: 1.26 },
      { direction: "RL", x: 70, y: 189.8, zoom: 1.26 },
      { direction: "TB", x: 50, y: 185.8, zoom: 1.46 },
      { direction: "BT", x: 50, y: 155.8, zoom: 1.46 },
    ] as const;
    for (const item of cases) {
      const ref = createRef<StDagHandle>();
      const { unmount } = render(
        <StDag
          ref={ref}
          nodes={nodes}
          edges={edges}
          layoutEngine={makeEngine()}
          planarity={alwaysPlanar}
          width={800}
          height={400}
          direction={item.direction}
          fitView={{ padding: { source: 100, target: 70, start: 50, end: 20 } }}
        />,
      );
      await waitFor(() => expect(ref.current?.getViewport().x).toBeCloseTo(item.x, 2));
      const viewport = ref.current?.getViewport();
      expect(viewport?.zoom).toBeCloseTo(item.zoom, 3);
      expect(viewport?.y).toBeCloseTo(item.y, 2);
      unmount();
    }
  });

  it("fitView 显式 options 按字段覆盖 prop 默认，未提供方向回退 32", async () => {
    const ref = createRef<StDagHandle>();
    render(
      <StDag
        ref={ref}
        nodes={nodes}
        edges={edges}
        layoutEngine={makeEngine()}
        planarity={alwaysPlanar}
        width={800}
        height={400}
        fitView={{ padding: { source: 100 } }}
      />,
    );
    await waitFor(() => expect(ref.current?.getViewport().x).toBeCloseTo(100, 2));

    act(() => ref.current?.fitView({ padding: { source: 0 } }));
    const viewport = ref.current?.getViewport();
    expect(viewport?.zoom).toBeCloseTo(1.536, 3);
    expect(viewport?.x).toBeCloseTo(0, 2);
    expect(viewport?.y).toBeCloseTo(169.28, 2);
  });

  it("fitView padding 支持数字简写，四向同值且可被显式参数覆盖", async () => {
    const ref = createRef<StDagHandle>();
    render(
      <StDag
        ref={ref}
        nodes={nodes}
        edges={edges}
        layoutEngine={makeEngine()}
        planarity={alwaysPlanar}
        width={800}
        height={400}
        fitView={{ padding: 10 }}
      />,
    );
    await waitFor(() => expect(ref.current?.getViewport().x).toBeCloseTo(10, 2));
    expect(ref.current?.getViewport().zoom).toBeCloseTo(1.56, 3);
    expect(ref.current?.getViewport().y).toBeCloseTo(168.8, 2);

    act(() => ref.current?.fitView({ padding: 20 }));
    const viewport = ref.current?.getViewport();
    expect(viewport?.zoom).toBeCloseTo(1.52, 3);
    expect(viewport?.x).toBeCloseTo(20, 2);
    expect(viewport?.y).toBeCloseTo(169.6, 2);
  });

  it("fitView 选项 minZoom/maxZoom 约束自动与手动拟合，并可被调用参数覆盖", async () => {
    const ref = createRef<StDagHandle>();
    render(
      <StDag
        ref={ref}
        nodes={nodes}
        edges={edges}
        layoutEngine={makeEngine()}
        planarity={alwaysPlanar}
        width={800}
        height={400}
        fitView={{ maxZoom: 1 }}
      />,
    );
    await waitFor(() => expect(ref.current?.getViewport().x).toBeCloseTo(150, 5));
    expect(ref.current?.getViewport().zoom).toBe(1);
    expect(ref.current?.getViewport().y).toBeCloseTo(180, 5);

    act(() => ref.current?.fitView({ maxZoom: 1.2 }));
    expect(ref.current?.getViewport().zoom).toBeCloseTo(1.2, 5);
    expect(ref.current?.getViewport().x).toBeCloseTo(100, 5);
    expect(ref.current?.getViewport().y).toBeCloseTo(176, 5);

    act(() => ref.current?.fitView());
    expect(ref.current?.getViewport().zoom).toBe(1);
  });

  it("fitView 选项范围与全局 minZoom/maxZoom 取交集，非法值回退默认", async () => {
    const ref = createRef<StDagHandle>();
    render(
      <StDag
        ref={ref}
        nodes={nodes}
        edges={edges}
        layoutEngine={makeEngine()}
        planarity={alwaysPlanar}
        width={800}
        height={400}
        minZoom={0.5}
        maxZoom={1.1}
        fitView={{ minZoom: 0.2, maxZoom: 1.5 }}
      />,
    );
    await waitFor(() => expect(ref.current?.getViewport().zoom).toBe(1.1));

    act(() => ref.current?.fitView({ minZoom: Number.NaN, maxZoom: 0 }));
    expect(ref.current?.getViewport().zoom).toBe(1.1);

    act(() => ref.current?.fitView({ maxZoom: 1 }));
    expect(ref.current?.getViewport().zoom).toBe(1);
  });

  it("默认缩放范围为 0.5 ~ 2", async () => {
    const ref = createRef<StDagHandle>();
    render(
      <StDag
        ref={ref}
        nodes={nodes}
        edges={edges}
        layoutEngine={makeEngine()}
        planarity={alwaysPlanar}
        width={800}
        height={400}
      />,
    );
    await waitFor(() => expect(ref.current?.getLayoutStatus()?.certified).toBe(true));

    act(() => {
      for (let index = 0; index < 20; index++) ref.current?.zoomOut();
    });
    expect(ref.current?.getViewport().zoom).toBe(0.5);

    act(() => {
      for (let index = 0; index < 30; index++) ref.current?.zoomIn();
    });
    expect(ref.current?.getViewport().zoom).toBe(2);
  });

  it("fitView 与 zoomIn/zoomOut 的缩放结果收敛到 4 位小数", async () => {
    const ref = createRef<StDagHandle>();
    const wideEngine = vi.fn((input: LayoutInput): LayoutResult => ({
      positions: new Map(input.nodes.map((node, index) => [node.id, { x: index * 250, y: 0 }])),
      routes: new Map(),
      status: { certified: true },
    }));
    render(
      <StDag
        ref={ref}
        nodes={nodes}
        edges={edges}
        layoutEngine={wideEngine}
        planarity={alwaysPlanar}
        width={800}
        height={400}
      />,
    );
    await waitFor(() => expect(ref.current?.getLayoutStatus()?.certified).toBe(true));

    act(() => ref.current?.fitView());
    expect(ref.current?.getViewport().zoom).toBe(1.2267);

    act(() => ref.current?.zoomIn());
    expect(ref.current?.getViewport().zoom).toBe(1.472);

    act(() => ref.current?.zoomOut());
    expect(ref.current?.getViewport().zoom).toBe(1.2267);
  });
});

describe("StDag 校验与错误态", () => {
  it("默认使用内置平面性检查器与布局引擎", async () => {
    const { container } = render(<StDag nodes={nodes} edges={edges} width={800} height={400} />);

    await waitFor(() => expect(container.querySelector('[data-edge-id="a->t"]')).toBeTruthy());
    expect(container.querySelector('[data-node-id="s"]')).toBeTruthy();
  });

  it("非平面图不执行布局且不渲染图内容", async () => {
    const engine = makeEngine();
    const nonPlanar: PlanarityChecker = { test: () => ({ planar: false }) };
    const { container } = render(
      <StDag
        nodes={nodes}
        edges={edges}
        layoutEngine={engine}
        planarity={nonPlanar}
        width={800}
        height={400}
      />,
    );

    await act(async () => {
      await Promise.resolve();
    });
    expect(engine).not.toHaveBeenCalled();
    expect(container.querySelector("[data-edge-id]")).toBeNull();
    expect(container.querySelector(".st__error")).toBeNull();
  });

  it("多源图在结构校验阶段被拒绝", async () => {
    const engine = makeEngine();
    const { container } = render(
      <StDag
        nodes={[
          { id: "a", width: 100, height: 40 },
          { id: "b", width: 100, height: 40 },
        ]}
        edges={[]}
        layoutEngine={engine}
        planarity={alwaysPlanar}
        width={800}
        height={400}
      />,
    );

    await act(async () => {
      await Promise.resolve();
    });
    expect(engine).not.toHaveBeenCalled();
    expect(container.querySelector("[data-edge-id]")).toBeNull();
  });

  it("未认证布局不渲染错误态但上报状态", async () => {
    const engine = makeEngine({ certified: false, reason: "路由存在交叉" });
    const onLayoutStatus = vi.fn();
    const { container } = render(
      <StDag
        nodes={nodes}
        edges={edges}
        layoutEngine={engine}
        planarity={alwaysPlanar}
        width={800}
        height={400}
        onLayoutStatus={onLayoutStatus}
      />,
    );

    await waitFor(() =>
      expect(onLayoutStatus).toHaveBeenCalledWith({ certified: false, reason: "路由存在交叉" }),
    );
    expect(container.querySelector("[data-edge-id]")).toBeNull();
    expect(container.querySelector(".st__error")).toBeNull();
  });

  it("布局引擎抛错时不渲染错误态但上报状态", async () => {
    const engine = vi.fn(() => {
      throw new Error("boom");
    });
    const onLayoutStatus = vi.fn();
    const { container } = render(
      <StDag
        nodes={nodes}
        edges={edges}
        layoutEngine={engine}
        planarity={alwaysPlanar}
        width={800}
        height={400}
        onLayoutStatus={onLayoutStatus}
      />,
    );

    await waitFor(() =>
      expect(onLayoutStatus).toHaveBeenCalledWith(expect.objectContaining({ certified: false })),
    );
    expect(container.querySelector(".st__error")).toBeNull();
  });
});

describe("StDag 编辑事务", () => {
  it("扇出/扇入组插入走事务方法并更新图", async () => {
    const ref = createRef<StDagHandle>();
    const engine = makeEngine();
    const { container } = render(
      <StDag
        ref={ref}
        nodes={nodes}
        edges={edges}
        layoutEngine={engine}
        planarity={alwaysPlanar}
        width={800}
        height={400}
      />,
    );
    await waitFor(() => expect(container.querySelector('[data-edge-id="s->a"]')).toBeTruthy());

    let after: EditResult | undefined;
    await act(async () => {
      after = await ref.current?.insertNodeAfterNode("s", { id: "x", width: 100, height: 40 });
    });
    expect(after?.ok).toBe(true);
    expect(
      ref.current
        ?.getGraph()
        .edges.map((edge) => `${edge.source}->${edge.target}`)
        .sort(),
    ).toEqual(["a->t", "s->x", "x->a"]);

    let before: EditResult | undefined;
    await act(async () => {
      before = await ref.current?.insertNodeBeforeNode("t", { id: "y", width: 100, height: 40 });
    });
    expect(before?.ok).toBe(true);
    expect(
      ref.current
        ?.getGraph()
        .edges.map((edge) => `${edge.source}->${edge.target}`)
        .sort(),
    ).toEqual(["a->y", "s->x", "x->a", "y->t"]);

    let duplicate: EditResult | undefined;
    await act(async () => {
      duplicate = await ref.current?.insertNodeAfterNode("s", { id: "x", width: 100, height: 40 });
    });
    expect(duplicate?.ok).toBe(false);
    if (duplicate && !duplicate.ok) expect(duplicate.code).toBe("duplicate-node-id");
  });

  it("组插入候选图非法时回滚", async () => {
    const ref = createRef<StDagHandle>();
    const strictPlanarity: PlanarityChecker = {
      test: (vertices) => ({ planar: vertices.length <= 3 }),
    };
    const { container } = render(
      <StDag
        ref={ref}
        nodes={nodes}
        edges={edges}
        layoutEngine={makeEngine()}
        planarity={strictPlanarity}
        width={800}
        height={400}
      />,
    );
    await waitFor(() => expect(container.querySelector('[data-edge-id="s->a"]')).toBeTruthy());

    let rollback: EditResult | undefined;
    await act(async () => {
      rollback = await ref.current?.insertNodeAfterNode("s", { id: "x", width: 100, height: 40 });
    });
    expect(rollback?.ok).toBe(false);
    if (rollback && !rollback.ok) expect(rollback.code).toBe("invalid-graph");
    expect(ref.current?.getGraph().nodes.map((node) => node.id)).toEqual(["s", "a", "t"]);
    expect(container.querySelector('[data-node-id="x"]')).toBeNull();
  });

  it("移动节点时把上一轮分支顺序传给布局引擎", async () => {
    const engine = vi.fn((input: LayoutInput): LayoutResult => ({
      positions: new Map(input.nodes.map((node, index) => [node.id, { x: index * 200, y: 0 }])),
      routes: new Map(
        input.edges.map((edge) => [
          edge.id ?? `${edge.source}->${edge.target}`,
          [
            { x: 0, y: 20 },
            { x: 100, y: 20 },
          ],
        ]),
      ),
      branchOrder: [["branch-a"], ["branch-b"]],
      status: { certified: true },
    }));
    const ref = createRef<StDagHandle>();
    const chainNodes: Node[] = ["s", "a", "b", "t"].map((id) => ({
      id,
      width: 100,
      height: 40,
    }));
    const chainEdges: Edge[] = [
      { source: "s", target: "a" },
      { source: "a", target: "b" },
      { source: "b", target: "t" },
    ];
    render(
      <StDag
        ref={ref}
        nodes={chainNodes}
        edges={chainEdges}
        layoutEngine={engine}
        planarity={alwaysPlanar}
        width={800}
        height={400}
      />,
    );
    await waitFor(() => expect(engine).toHaveBeenCalled());

    let moved: EditResult | undefined;
    await act(async () => {
      moved = await ref.current?.moveNodeAfterNode("a", "b");
    });

    expect(moved?.ok).toBe(true);
    expect(engine.mock.calls.at(-1)?.[0].branchOrder).toEqual([["branch-a"], ["branch-b"]]);
  });

  it("提交插入/移动，并在候选图非法时回滚", async () => {
    const ref = createRef<StDagHandle>();
    const engine = makeEngine();
    const { container } = render(
      <StDag
        ref={ref}
        nodes={nodes}
        edges={edges}
        layoutEngine={engine}
        planarity={alwaysPlanar}
        width={800}
        height={400}
      />,
    );
    await waitFor(() => expect(container.querySelector('[data-edge-id="a->t"]')).toBeTruthy());

    let inserted: EditResult | undefined;
    await act(async () => {
      inserted = await ref.current?.insertNodeOnEdge("a->t", {
        id: "x",
        data: { label: "新节点" },
        width: 100,
        height: 40,
      });
    });
    expect(inserted?.ok).toBe(true);
    await waitFor(() => expect(container.querySelector('[data-node-id="x"]')).toBeTruthy());
    expect(ref.current?.getGraph().edges.map((edge) => `${edge.source}->${edge.target}`)).toEqual([
      "s->a",
      "a->x",
      "x->t",
    ]);

    let moved: EditResult | undefined;
    await act(async () => {
      moved = await ref.current?.moveNodeToEdge("x", "s->a");
    });
    expect(moved?.ok).toBe(true);
    expect(ref.current?.getGraph().edges.map((edge) => `${edge.source}->${edge.target}`)).toEqual([
      "a->t",
      "s->x",
      "x->a",
    ]);

    const strictPlanarity: PlanarityChecker = {
      test: (vertices) => ({ planar: vertices.length <= 3 }),
    };
    const rejectedRef = createRef<StDagHandle>();
    const rejected = render(
      <StDag
        ref={rejectedRef}
        nodes={nodes}
        edges={edges}
        layoutEngine={makeEngine()}
        planarity={strictPlanarity}
        width={800}
        height={400}
      />,
    );
    await waitFor(() =>
      expect(rejected.container.querySelector('[data-edge-id="a->t"]')).toBeTruthy(),
    );

    let rollback: EditResult | undefined;
    await act(async () => {
      rollback = await rejectedRef.current?.insertNodeOnEdge("a->t", {
        id: "y",
        width: 100,
        height: 40,
      });
    });
    expect(rollback?.ok).toBe(false);
    if (rollback && !rollback.ok) expect(rollback.code).toBe("invalid-graph");
    expect(rejectedRef.current?.getGraph().nodes.map((node) => node.id)).toEqual(["s", "a", "t"]);
    expect(rejected.container.querySelector('[data-node-id="y"]')).toBeNull();
  });
});

describe("StDag 节点删除", () => {
  it("deleteNodes 删除节点、清空选中并拒绝非法删除", async () => {
    const ref = createRef<StDagHandle>();
    const onGraphChange = vi.fn();
    const onSelectionChange = vi.fn();
    const { container } = render(
      <StDag
        ref={ref}
        nodes={nodes}
        edges={edges}
        layoutEngine={makeEngine()}
        planarity={alwaysPlanar}
        width={800}
        height={400}
        onGraphChange={onGraphChange}
        onSelectionChange={onSelectionChange}
      />,
    );
    await waitFor(() => expect(container.querySelector('[data-edge-id="a->t"]')).toBeTruthy());

    act(() => {
      ref.current?.selectNode("a");
    });
    expect(ref.current?.getNode("a")?.selected).toBe(true);

    let result: EditResult | undefined;
    await act(async () => {
      result = await ref.current?.deleteNodes(["a"]);
    });
    expect(result?.ok).toBe(true);
    expect(ref.current?.getGraph().nodes.map((node) => node.id)).toEqual(["s", "t"]);
    expect(ref.current?.getGraph().edges.map((edge) => `${edge.source}->${edge.target}`)).toEqual([
      "s->t",
    ]);
    expect(onSelectionChange).toHaveBeenLastCalledWith(null);
    expect(onGraphChange).toHaveBeenCalledTimes(1);

    let rejected: EditResult | undefined;
    await act(async () => {
      rejected = await ref.current?.deleteNodes(["s", "t"]);
    });
    expect(rejected?.ok).toBe(false);
    if (rejected && !rejected.ok) expect(rejected.code).toBe("undeletable-node");
    expect(ref.current?.getGraph().nodes.map((node) => node.id)).toEqual(["s", "t"]);
  });

  it("deletable 开启后内置中间节点显示删除按钮，source/target 内置不可删除", async () => {
    const ref = createRef<StDagHandle>();
    const engine = makeEngine();
    const onSelectionChange = vi.fn();
    const renderDag = (deletable: boolean) => (
      <StDag
        ref={ref}
        nodes={nodes}
        edges={edges}
        layoutEngine={engine}
        planarity={alwaysPlanar}
        width={800}
        height={400}
        deletable={deletable}
        onSelectionChange={onSelectionChange}
      />
    );
    const { container, rerender } = render(renderDag(false));
    await waitFor(() => expect(container.querySelector('[data-edge-id="a->t"]')).toBeTruthy());
    expect(container.querySelector(".st__node-delete")).toBeNull();

    rerender(renderDag(true));
    await waitFor(() =>
      expect(container.querySelector('[data-node-id="a"] .st__node-delete')).toBeTruthy(),
    );
    expect(container.querySelector('[data-node-id="s"] .st__node-delete')).toBeNull();
    expect(container.querySelector('[data-node-id="t"] .st__node-delete')).toBeNull();

    const button = container.querySelector('[data-node-id="a"] .st__node-delete');
    if (!button) throw new Error("缺少删除按钮");
    fireEvent.click(button);
    await waitFor(() => expect(container.querySelector('[data-node-id="a"]')).toBeNull());
    expect(ref.current?.getGraph().nodes.map((node) => node.id)).toEqual(["s", "t"]);
    expect(onSelectionChange).not.toHaveBeenCalled();
  });

  it("非受控模式删除后直接更新内部图", async () => {
    const ref = createRef<StDagHandle>();
    const engine = makeEngine();
    const onGraphChange = vi.fn();
    const { container } = render(
      <StDag
        ref={ref}
        defaultNodes={nodes}
        defaultEdges={edges}
        layoutEngine={engine}
        planarity={alwaysPlanar}
        width={800}
        height={400}
        deletable
        onGraphChange={onGraphChange}
      />,
    );
    await waitFor(() => expect(container.querySelector('[data-edge-id="a->t"]')).toBeTruthy());

    const button = container.querySelector('[data-node-id="a"] .st__node-delete');
    if (!button) throw new Error("缺少删除按钮");
    fireEvent.click(button);
    await waitFor(() => expect(container.querySelector('[data-node-id="a"]')).toBeNull());
    expect(ref.current?.getGraph().nodes.map((node) => node.id)).toEqual(["s", "t"]);
    expect(onGraphChange).toHaveBeenCalledTimes(1);
  });

  it("自定义节点收到 deletable 与 deleteNode", async () => {
    const propsById: Record<string, NodeProps> = {};
    const customNodes: Node[] = ["s", "a", "t"].map((id) => ({
      id,
      type: "custom",
      width: 100,
      height: 40,
    }));
    const customEdges: Edge[] = [
      { source: "s", target: "a" },
      { source: "a", target: "t" },
    ];
    const ref = createRef<StDagHandle>();
    render(
      <StDag
        ref={ref}
        nodes={customNodes}
        edges={customEdges}
        nodeTypes={{
          custom: (props) => {
            propsById[props.id] = props;
            return <span>{props.id}</span>;
          },
        }}
        layoutEngine={makeEngine()}
        planarity={alwaysPlanar}
        width={800}
        height={400}
        deletable
      />,
    );
    await waitFor(() => expect(propsById.a).toBeTruthy());
    expect(propsById.s?.deletable).toBe(false);
    expect(propsById.a?.deletable).toBe(true);
    expect(propsById.t?.deletable).toBe(false);
    expect(propsById.a?.structure).toMatchObject({
      parallel: false,
      isSource: false,
      isTarget: false,
    });

    let result: EditResult | undefined;
    await act(async () => {
      result = await propsById.a!.deleteNode();
    });
    expect(result?.ok).toBe(true);
    expect(ref.current?.getGraph().nodes.map((node) => node.id)).toEqual(["s", "t"]);
  });

  it("deletable 函数按结构判定业务节点，source/target 内置不可删除", async () => {
    const ref = createRef<StDagHandle>();
    const seen: Record<string, NodeProps["structure"]> = {};
    const branchNodes: Node[] = ["s", "a", "b", "t"].map((id) => ({
      id,
      width: 100,
      height: 40,
    }));
    const branchEdges: Edge[] = [
      { source: "s", target: "a" },
      { source: "s", target: "b" },
      { source: "a", target: "t" },
      { source: "b", target: "t" },
    ];
    const { container } = render(
      <StDag
        ref={ref}
        nodes={branchNodes}
        edges={branchEdges}
        layoutEngine={makeEngine()}
        planarity={alwaysPlanar}
        width={800}
        height={400}
        deletable={(node, structure) => {
          seen[node.id] = structure;
          return node.id !== "b";
        }}
      />,
    );
    await waitFor(() => expect(seen.a).toBeTruthy());
    expect(seen.a).toMatchObject({
      parallel: true,
      branchCount: 2,
      branchIndex: 0,
      branchSize: 1,
      isSource: false,
      isTarget: false,
    });
    expect(seen.s).toBeUndefined();
    expect(seen.t).toBeUndefined();
    expect(container.querySelector('[data-node-id="a"] .st__node-delete')).toBeTruthy();
    expect(container.querySelector('[data-node-id="b"] .st__node-delete')).toBeNull();
    expect(container.querySelector('[data-node-id="s"] .st__node-delete')).toBeNull();
    expect(container.querySelector('[data-node-id="t"] .st__node-delete')).toBeNull();

    let rejectedSource: EditResult | undefined;
    await act(async () => {
      rejectedSource = await ref.current?.deleteNodes(["s"]);
    });
    expect(rejectedSource?.ok).toBe(false);
    if (rejectedSource && !rejectedSource.ok) expect(rejectedSource.code).toBe("undeletable-node");

    let rejectedBusiness: EditResult | undefined;
    await act(async () => {
      rejectedBusiness = await ref.current?.deleteNodes(["b"]);
    });
    expect(rejectedBusiness?.ok).toBe(false);
    if (rejectedBusiness && !rejectedBusiness.ok)
      expect(rejectedBusiness.code).toBe("undeletable-node");
    expect(ref.current?.getGraph().nodes.map((node) => node.id)).toEqual(["s", "a", "b", "t"]);

    const button = container.querySelector('[data-node-id="a"] .st__node-delete');
    if (!button) throw new Error("缺少删除按钮");
    fireEvent.click(button);
    await waitFor(() => expect(container.querySelector('[data-node-id="a"]')).toBeNull());
    expect(ref.current?.getGraph().edges.map((edge) => `${edge.source}->${edge.target}`)).toEqual([
      "s->b",
      "b->t",
    ]);
  });

  it("onBeforeDelete 返回的节点一次性原子删除，onDelete 通知实际删除节点", async () => {
    const ref = createRef<StDagHandle>();
    const chainNodes: Node[] = ["s", "a", "b", "t"].map((id) => ({
      id,
      width: 100,
      height: 40,
      data: {},
    }));
    const chainEdges: Edge[] = [
      { source: "s", target: "a" },
      { source: "a", target: "b" },
      { source: "b", target: "t" },
    ];
    const onGraphChange = vi.fn();
    const onDelete = vi.fn();
    const resolver = vi.fn((params: BeforeDeleteParams) => {
      expect(params.nodeIds).toEqual(["a"]);
      expect(params.graph.nodes.map((node) => node.id)).toEqual(["s", "a", "b", "t"]);
      expect(params.nodeStructures.get("b")?.isTarget).toBe(false);
      return [...params.nodeIds, "b"];
    });
    const engine = makeEngine();
    const { container } = render(
      <StDag
        ref={ref}
        nodes={chainNodes}
        edges={chainEdges}
        layoutEngine={engine}
        planarity={alwaysPlanar}
        width={800}
        height={400}
        deletable
        onBeforeDelete={resolver}
        onDelete={onDelete}
        onGraphChange={onGraphChange}
      />,
    );
    await waitFor(() => expect(container.querySelector('[data-edge-id="b->t"]')).toBeTruthy());
    const layoutCalls = engine.mock.calls.length;

    let result: EditResult | undefined;
    await act(async () => {
      result = await ref.current?.deleteNodes(["a"]);
    });
    expect(result?.ok).toBe(true);
    expect(resolver).toHaveBeenCalledTimes(1);
    expect(engine.mock.calls.length).toBe(layoutCalls + 1);
    expect(onGraphChange).toHaveBeenCalledTimes(1);
    expect(ref.current?.getGraph().nodes.map((node) => node.id)).toEqual(["s", "t"]);
    expect(ref.current?.getGraph().edges.map((edge) => `${edge.source}->${edge.target}`)).toEqual([
      "s->t",
    ]);
    expect(onGraphChange.mock.calls[0][0].nodes.map((node: Node) => node.id)).toEqual(["s", "t"]);
    expect(onDelete).toHaveBeenCalledTimes(1);
    expect(onDelete.mock.calls[0][0].nodes.map((node: Node) => node.id)).toEqual(["a", "b"]);
    expect(
      onDelete.mock.calls[0][0].edges.map((edge: Edge) => `${edge.source}->${edge.target}`),
    ).toEqual(["s->a", "a->b", "b->t"]);
  });

  it("内置删除按钮与自定义节点 deleteNode 都经过 onBeforeDelete，任一扩展节点不可删则整批失败", async () => {
    const ref = createRef<StDagHandle>();
    const branchNodes: Node[] = ["s", "a", "b", "t"].map((id) => ({
      id,
      type: "custom",
      width: 100,
      height: 40,
    }));
    const branchEdges: Edge[] = [
      { source: "s", target: "a" },
      { source: "s", target: "b" },
      { source: "a", target: "t" },
      { source: "b", target: "t" },
    ];
    const resolver = vi.fn(({ nodeIds }: BeforeDeleteParams) => [...nodeIds, "b"]);
    const { container, rerender } = render(
      <StDag
        ref={ref}
        nodes={branchNodes}
        edges={branchEdges}
        layoutEngine={makeEngine()}
        planarity={alwaysPlanar}
        width={800}
        height={400}
        deletable={(node) => node.id !== "b"}
        onBeforeDelete={resolver}
      />,
    );
    await waitFor(() => expect(container.querySelector('[data-node-id="a"]')).toBeTruthy());
    const button = container.querySelector('[data-node-id="a"] .st__node-delete');
    if (!button) throw new Error("缺少删除按钮");
    fireEvent.click(button);
    await waitFor(() => expect(resolver).toHaveBeenCalledTimes(1));
    expect(resolver).toHaveBeenCalledWith(
      expect.objectContaining({
        nodeIds: ["a"],
        graph: expect.objectContaining({ nodes: expect.any(Array) }),
        nodeStructures: expect.any(Map),
      }),
    );
    expect(container.querySelector('[data-node-id="a"]')).toBeTruthy();
    expect(container.querySelector('[data-node-id="b"]')).toBeTruthy();
    const propsById: Record<string, NodeProps> = {};
    rerender(
      <StDag
        ref={ref}
        nodes={branchNodes}
        edges={branchEdges}
        nodeTypes={{
          custom: (props) => {
            propsById[props.id] = props;
            return <span>{props.id}</span>;
          },
        }}
        layoutEngine={makeEngine()}
        planarity={alwaysPlanar}
        width={800}
        height={400}
        deletable
        onBeforeDelete={resolver}
      />,
    );
    await waitFor(() => expect(propsById.a).toBeTruthy());
    let result: EditResult | undefined;
    await act(async () => {
      result = await propsById.a!.deleteNode();
    });
    expect(result?.ok).toBe(true);
    expect(resolver).toHaveBeenCalledTimes(2);
    expect(ref.current?.getGraph().nodes.map((node) => node.id)).toEqual(["s", "t"]);
  });

  it("useStDagState 受控模式通过 onGraphChange 同步删除结果", async () => {
    const ref = createRef<StDagHandle>();
    const chainNodes: Node[] = ["s", "a", "b", "t"].map((id) => ({
      id,
      width: 100,
      height: 40,
    }));
    const chainEdges: Edge[] = [
      { source: "s", target: "a" },
      { source: "a", target: "b" },
      { source: "b", target: "t" },
    ];
    const engine = makeEngine();
    function ControlledDag() {
      const dag = useStDagState({ nodes: chainNodes, edges: chainEdges });
      return (
        <StDag
          ref={ref}
          nodes={dag.nodes}
          edges={dag.edges}
          onGraphChange={dag.setGraph}
          layoutEngine={engine}
          planarity={alwaysPlanar}
          width={800}
          height={400}
          deletable
          onBeforeDelete={({ nodeIds }) => [...nodeIds, "b"]}
        />
      );
    }
    const { container } = render(<ControlledDag />);
    await waitFor(() => expect(container.querySelector('[data-node-id="a"]')).toBeTruthy());
    await act(async () => {
      await ref.current?.deleteNodes(["a"]);
    });
    await waitFor(() => expect(container.querySelector('[data-node-id="a"]')).toBeNull());
    expect(container.querySelector('[data-node-id="b"]')).toBeNull();
    expect(ref.current?.getGraph().nodes.map((node) => node.id)).toEqual(["s", "t"]);
  });

  it("批量 deleteNodes 时 onBeforeDelete 汇总整批请求并只调用一次", async () => {
    const ref = createRef<StDagHandle>();
    const chainNodes: Node[] = ["s", "a", "b", "t"].map((id) => ({
      id,
      width: 100,
      height: 40,
    }));
    const chainEdges: Edge[] = [
      { source: "s", target: "a" },
      { source: "a", target: "b" },
      { source: "b", target: "t" },
    ];
    const seen: string[][] = [];
    const { container } = render(
      <StDag
        ref={ref}
        nodes={chainNodes}
        edges={chainEdges}
        layoutEngine={makeEngine()}
        planarity={alwaysPlanar}
        width={800}
        height={400}
        deletable
        onBeforeDelete={({ nodeIds }) => {
          seen.push([...nodeIds]);
          return [...nodeIds, "t"];
        }}
      />,
    );
    await waitFor(() => expect(container.querySelector('[data-node-id="a"]')).toBeTruthy());
    let failed: EditResult | undefined;
    await act(async () => {
      failed = await ref.current?.deleteNodes(["a", "b"]);
    });
    expect(seen).toEqual([["a", "b"]]);
    expect(failed).toMatchObject({ ok: false, code: "undeletable-node" });
    expect(ref.current?.getGraph().nodes.map((node) => node.id)).toEqual(["s", "a", "b", "t"]);

    const seenValid: string[][] = [];
    const { container: validContainer } = render(
      <StDag
        ref={ref}
        nodes={chainNodes}
        edges={chainEdges}
        layoutEngine={makeEngine()}
        planarity={alwaysPlanar}
        width={800}
        height={400}
        deletable
        onBeforeDelete={({ nodeIds }) => {
          seenValid.push([...nodeIds]);
          return [...nodeIds, "b"];
        }}
      />,
    );
    await waitFor(() => expect(validContainer.querySelector('[data-node-id="a"]')).toBeTruthy());
    await act(async () => {
      await ref.current?.deleteNodes(["a", "b"]);
    });
    expect(seenValid).toEqual([["a", "b"]]);
    expect(ref.current?.getGraph().nodes.map((node) => node.id)).toEqual(["s", "t"]);
  });

  it("onBeforeDelete 抛错、返回非法值时删除失败；返回空数组取消删除且不通知 onDelete", async () => {
    const ref = createRef<StDagHandle>();
    const onDelete = vi.fn();
    const { container, rerender } = render(
      <StDag
        ref={ref}
        nodes={nodes}
        edges={edges}
        layoutEngine={makeEngine()}
        planarity={alwaysPlanar}
        width={800}
        height={400}
        deletable
        onDelete={onDelete}
        onBeforeDelete={() => {
          throw new Error("级联失败");
        }}
      />,
    );
    await waitFor(() => expect(container.querySelector('[data-edge-id="a->t"]')).toBeTruthy());
    let result: EditResult | undefined;
    await act(async () => {
      result = await ref.current?.deleteNodes(["a"]);
    });
    expect(result).toMatchObject({ ok: false, code: "delete-before-failed" });
    expect(onDelete).not.toHaveBeenCalled();
    expect(ref.current?.getGraph().nodes.map((node) => node.id)).toEqual(["s", "a", "t"]);

    rerender(
      <StDag
        ref={ref}
        nodes={nodes}
        edges={edges}
        layoutEngine={makeEngine()}
        planarity={alwaysPlanar}
        width={800}
        height={400}
        deletable
        onDelete={onDelete}
        onBeforeDelete={async () => ["not-exist"]}
      />,
    );
    await waitFor(() => expect(container.querySelector('[data-edge-id="a->t"]')).toBeTruthy());
    await act(async () => {
      result = await ref.current?.deleteNodes(["a"]);
    });
    expect(result).toMatchObject({ ok: false, code: "node-not-found" });
    expect(onDelete).not.toHaveBeenCalled();
    expect(ref.current?.getGraph().nodes.map((node) => node.id)).toEqual(["s", "a", "t"]);

    rerender(
      <StDag
        ref={ref}
        nodes={nodes}
        edges={edges}
        layoutEngine={makeEngine()}
        planarity={alwaysPlanar}
        width={800}
        height={400}
        deletable
        onDelete={onDelete}
        onBeforeDelete={() => []}
      />,
    );
    await waitFor(() => expect(container.querySelector('[data-edge-id="a->t"]')).toBeTruthy());
    await act(async () => {
      result = await ref.current?.deleteNodes(["a"]);
    });
    expect(result?.ok).toBe(true);
    expect(onDelete).not.toHaveBeenCalled();
    expect(ref.current?.getGraph().nodes.map((node) => node.id)).toEqual(["s", "a", "t"]);
  });
});

describe("StDag 尺寸解析", () => {
  it("无配置尺寸且未测量时不回退默认值", async () => {
    const onLayoutStatus = vi.fn();
    const engine = makeEngine();
    const { container } = render(
      <StDag
        nodes={[
          { id: "s", type: "source", data: { label: "开始" } },
          { id: "t", type: "target", data: { label: "结束" } },
        ]}
        edges={[{ source: "s", target: "t" }]}
        layoutEngine={engine}
        width={800}
        height={400}
        onLayoutStatus={onLayoutStatus}
      />,
    );

    await act(async () => {
      await Promise.resolve();
    });

    expect(engine).not.toHaveBeenCalled();
    expect(container.querySelector('[data-edge-id="s->t"]')).toBeNull();
    expect(onLayoutStatus).not.toHaveBeenCalledWith(expect.objectContaining({ certified: true }));
  });
});

describe("根节点 id", () => {
  it("未传 id 时使用 st-dag- 前缀，传入 id 时使用传入值", () => {
    const { rerender } = render(<StDag nodes={nodes} edges={edges} planarity={alwaysPlanar} />);
    const root = screen.getByTestId("st-dag");
    expect(root.id).toMatch(/^st-dag-/);

    rerender(<StDag id="my-dag" nodes={nodes} edges={edges} planarity={alwaysPlanar} />);
    expect(screen.getByTestId("st-dag").id).toBe("my-dag");
  });
});

describe("findEdgeIdAt", () => {
  it("从子元素向上查找边 id，无命中返回 null", () => {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    const group = document.createElementNS("http://www.w3.org/2000/svg", "g");
    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    group.setAttribute("data-edge-id", "a->t");
    group.appendChild(path);
    svg.appendChild(group);
    document.body.appendChild(svg);

    expect(findEdgeIdAt(path)).toBe("a->t");
    expect(findEdgeIdAt(svg)).toBeNull();
    expect(findEdgeIdAt(document.body)).toBeNull();
    expect(findEdgeIdAt(null)).toBeNull();

    svg.remove();
  });
});
