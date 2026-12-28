import { createRef } from "react";
import { act, fireEvent, render, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";
import StDag from "../container/StDag.tsx";
import type { StDagHandle, NodeProps } from "../types/canvas.ts";
import type { Edge, Node } from "../types/st.ts";
import "../styles/style.css";
import { waitFitView } from "./_helper.ts";

const nodes: Node[] = ["s", "a", "b", "t"].map((id) => ({
  id,
  type: "card",
  data: {},
  width: 100,
  height: 40,
}));

const edges: Edge[] = [
  { source: "s", target: "a" },
  { source: "a", target: "b" },
  { source: "b", target: "t" },
];

function CardNode({ id }: NodeProps) {
  return <span>{id}</span>;
}

function startDrag(nodeId: string, clientX: number, clientY: number) {
  const node = document.querySelector<HTMLElement>(`[data-node-id="${nodeId}"]`);
  if (!node) throw new Error(`缺少节点 ${nodeId}`);
  fireEvent.pointerDown(node, { pointerId: 1, button: 0, clientX, clientY });
  fireEvent.pointerMove(window, { pointerId: 1, clientX: clientX + 8, clientY });
}

describe("NodeGhost（真实浏览器）", () => {
  it("默认幽灵从节点轮廓动画成圆形，尺寸随画布缩放、跟随指针并位于点位层之上", async () => {
    const ref = createRef<StDagHandle>();
    const { container } = render(
      <StDag
        ref={ref}
        defaultNodes={nodes}
        defaultEdges={edges}
        nodeTypes={{ card: CardNode }}
        movable
        fitView
        width={800}
        height={400}
      />,
    );
    await waitFor(() => expect(container.querySelector('[data-node-id="a"]')).toBeTruthy());
    await waitFitView();
    const zoom = ref.current!.getViewport().zoom;
    const node = container.querySelector<HTMLElement>('[data-node-id="a"]')!;
    const nodeRect = node.getBoundingClientRect();
    const pointerX = nodeRect.left + nodeRect.width / 2;
    const pointerY = nodeRect.top + nodeRect.height / 2;

    startDrag("a", pointerX, pointerY);
    await waitFor(() => expect(container.querySelector("[data-st-node-ghost]")).toBeTruthy());
    await waitFor(() =>
      expect(container.querySelectorAll("[data-st-drop-target]").length).toBeGreaterThan(0),
    );
    const ghost = container.querySelector<HTMLElement>("[data-st-node-ghost]")!;
    expect(ghost.className).toBe("st__node-ghost");
    expect(ghost.querySelector("*")).toBeNull();
    expect(getComputedStyle(ghost).animationName).toContain("st-node-ghost-morph");
    expect(ghost.style.getPropertyValue("--st-node-ghost-size")).toBe("24px");
    expect(ghost.style.getPropertyValue("--st-node-ghost-origin-width")).toBe("100px");
    expect(ghost.style.getPropertyValue("--st-node-ghost-origin-height")).toBe("40px");

    const viewport = container.querySelector<HTMLElement>(".st__viewport")!;
    const siteLayer = container.querySelector<HTMLElement>(".st__drag-sites-layer")!;
    expect(ghost.parentElement).toBe(viewport);
    expect(
      siteLayer.compareDocumentPosition(ghost) & globalThis.Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();

    await waitFor(
      () => {
        const rect = ghost.getBoundingClientRect();
        expect(rect.width).toBeCloseTo(24 * zoom, 0);
        expect(rect.height).toBeCloseTo(24 * zoom, 0);
      },
      { timeout: 1500 },
    );
    const ghostRect = ghost.getBoundingClientRect();
    expect(ghostRect.left + ghostRect.width / 2).toBeCloseTo(pointerX + 8, 0);
    expect(ghostRect.top + ghostRect.height / 2).toBeCloseTo(pointerY, 0);

    const nextX = pointerX + 40;
    const nextY = pointerY + 30;
    fireEvent.pointerMove(window, { pointerId: 1, clientX: nextX, clientY: nextY });
    await waitFor(() => {
      const rect = ghost.getBoundingClientRect();
      expect(rect.left + rect.width / 2).toBeCloseTo(nextX, 0);
      expect(rect.top + rect.height / 2).toBeCloseTo(nextY, 0);
    });

    await act(async () => {
      ref.current!.zoomIn();
    });
    const zoomed = ref.current!.getViewport().zoom;
    expect(zoomed).toBeGreaterThan(zoom);
    await waitFor(() => {
      const rect = ghost.getBoundingClientRect();
      expect(rect.width).toBeCloseTo(24 * zoomed, 0);
      expect(rect.height).toBeCloseTo(24 * zoomed, 0);
    });
    fireEvent.keyDown(window, { key: "Escape" });
    await waitFor(() => expect(container.querySelector("[data-st-node-ghost]")).toBeNull());
  });

  it("自定义 render 直接输出 DOM、自行定位并接收解析后的定位参数", async () => {
    const ref = createRef<StDagHandle>();
    const { container } = render(
      <StDag
        ref={ref}
        defaultNodes={nodes}
        defaultEdges={edges}
        nodeTypes={{ card: CardNode }}
        movable
        fitView
        width={800}
        height={400}
        nodeGhost={{
          size: 30,
          render: ({ node, size, left, top, overTarget }) => (
            <div
              data-testid="custom-ghost"
              data-node={node?.id}
              data-size={String(size)}
              data-over-target={String(overTarget)}
              style={{
                position: "absolute",
                left,
                top,
                width: 80,
                height: 40,
                transform: "translate(-50%, -50%)",
                pointerEvents: "none",
              }}
            />
          ),
        }}
      />,
    );
    await waitFor(() => expect(container.querySelector('[data-node-id="a"]')).toBeTruthy());
    await waitFitView();
    const zoom = ref.current!.getViewport().zoom;
    const node = container.querySelector<HTMLElement>('[data-node-id="a"]')!;
    const nodeRect = node.getBoundingClientRect();
    startDrag("a", nodeRect.left + 10, nodeRect.top + 10);
    await waitFor(() =>
      expect(container.querySelector('[data-testid="custom-ghost"]')).toBeTruthy(),
    );
    const custom = container.querySelector<HTMLElement>('[data-testid="custom-ghost"]')!;
    expect(custom.getAttribute("data-node")).toBe("a");
    expect(custom.getAttribute("data-size")).toBe("30");
    expect(custom.getAttribute("data-over-target")).toBe("false");
    expect(container.querySelector("[data-st-node-ghost]")).toBeNull();
    expect(custom.parentElement).toBe(container.querySelector(".st__viewport"));
    const customRect = custom.getBoundingClientRect();
    expect(customRect.width).toBeCloseTo(80 * zoom, 0);
    expect(customRect.height).toBeCloseTo(40 * zoom, 0);

    await waitFor(() =>
      expect(container.querySelectorAll("[data-st-drop-target]").length).toBeGreaterThan(0),
    );
    const target = container.querySelector<HTMLElement>("[data-st-drop-target]")!;
    const rootRect = container
      .querySelector<HTMLElement>('[data-testid="st-dag"]')!
      .getBoundingClientRect();
    const vp = ref.current!.getViewport();
    const targetX = rootRect.left + vp.x + Number.parseFloat(target.style.left) * vp.zoom;
    const targetY = rootRect.top + vp.y + Number.parseFloat(target.style.top) * vp.zoom;
    fireEvent.pointerMove(window, { pointerId: 1, clientX: targetX, clientY: targetY });
    await waitFor(() => expect(custom.getAttribute("data-over-target")).toBe("true"));
    expect(
      container
        .querySelector(`[data-st-drop-target="${target.dataset.stDropTarget}"]`)
        ?.getAttribute("data-active"),
    ).toBe("true");
    expect(custom.style.left).not.toBe("");
    expect(custom.style.top).not.toBe("");
    fireEvent.keyDown(window, { key: "Escape" });
  });

  it("默认尺寸取 min(节点短边, 点位尺寸)，全局 nodeGhost.size 可覆盖", async () => {
    const renderWith = (props: { ghostSize?: number; size?: number }) =>
      render(
        <StDag
          defaultNodes={nodes}
          defaultEdges={edges}
          nodeTypes={{ card: CardNode }}
          movable
          fitView
          width={800}
          height={400}
          nodeGhost={props.ghostSize === undefined ? undefined : { size: props.ghostSize }}
          dropSites={props.size === undefined ? undefined : { size: props.size, enabled: true }}
        />,
      );
    const startAndRead = async (view: ReturnType<typeof render>) => {
      await waitFor(() => expect(view.container.querySelector('[data-node-id="a"]')).toBeTruthy());
      await waitFitView();
      const node = view.container.querySelector<HTMLElement>('[data-node-id="a"]')!;
      const nodeRect = node.getBoundingClientRect();
      fireEvent.pointerDown(node, {
        pointerId: 1,
        button: 0,
        clientX: nodeRect.left + 10,
        clientY: nodeRect.top + 10,
      });
      fireEvent.pointerMove(window, {
        pointerId: 1,
        clientX: nodeRect.left + 18,
        clientY: nodeRect.top + 10,
      });
      await waitFor(() =>
        expect(view.container.querySelector("[data-st-node-ghost]")).toBeTruthy(),
      );
      const ghost = view.container.querySelector<HTMLElement>("[data-st-node-ghost]")!;
      const scaleMatch = view.container
        .querySelector<HTMLElement>(".st__viewport")!
        .style.transform.match(/scale\(([^)]+)\)/);
      return {
        ghost,
        zoom: scaleMatch ? Number.parseFloat(scaleMatch[1]) : 1,
      };
    };

    // 节点短边 40，落点标记 30 => 30
    const view30 = renderWith({ size: 30 });
    const marker30 = await startAndRead(view30);
    expect(marker30.ghost.style.getPropertyValue("--st-node-ghost-size")).toBe("30px");
    await waitFor(
      () => {
        const rect = marker30.ghost.getBoundingClientRect();
        expect(rect.width).toBeCloseTo(30 * marker30.zoom, 0);
        expect(rect.height).toBeCloseTo(30 * marker30.zoom, 0);
      },
      { timeout: 2000 },
    );
    fireEvent.keyDown(window, { key: "Escape" });
    view30.unmount();

    // 节点短边 40，落点标记 60 => 取节点短边 40
    const view60 = renderWith({ size: 60 });
    const marker60 = await startAndRead(view60);
    expect(marker60.ghost.style.getPropertyValue("--st-node-ghost-size")).toBe("40px");
    fireEvent.keyDown(window, { key: "Escape" });
    view60.unmount();

    // 全局显式配置优先
    const viewExplicit = renderWith({ ghostSize: 28, size: 24 });
    const explicit = await startAndRead(viewExplicit);
    expect(explicit.ghost.style.getPropertyValue("--st-node-ghost-size")).toBe("28px");
    await waitFor(
      () => {
        const rect = explicit.ghost.getBoundingClientRect();
        expect(rect.width).toBeCloseTo(28 * explicit.zoom, 0);
        expect(rect.height).toBeCloseTo(28 * explicit.zoom, 0);
      },
      { timeout: 2000 },
    );
    fireEvent.keyDown(window, { key: "Escape" });
    viewExplicit.unmount();
  });
});
