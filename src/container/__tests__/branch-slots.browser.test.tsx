import { render } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";
import { NodeDropTargets, StDag } from "../../index.ts";
import type { StDagGraph, StDagHandle } from "../../types/index.ts";

const GRAPH: StDagGraph = {
  nodes: [
    { id: "s", type: "source", data: { label: "s" } },
    { id: "a", data: { label: "a" } },
    { id: "b", data: { label: "b" } },
    { id: "c", data: { label: "c" } },
    { id: "d", data: { label: "d" } },
    { id: "t", type: "target", data: { label: "t" } },
  ],
  edges: [
    { source: "s", target: "a" },
    { source: "s", target: "b" },
    { source: "a", target: "c" },
    { source: "b", target: "c" },
    { source: "c", target: "d" },
    { source: "d", target: "t" },
  ],
};

const COMPLEX: StDagGraph = {
  nodes: [
    { id: "Start", type: "source", data: { label: "Start" } },
    { id: "A-1", data: { label: "A-1" } },
    { id: "A-2", data: { label: "A-2" } },
    { id: "j", type: "junction", width: 0, height: 0, interactive: false },
    { id: "B1", data: { label: "B1" } },
    { id: "B2-1", data: { label: "B2-1" } },
    { id: "B2-2", data: { label: "B2-2" } },
    { id: "B3", data: { label: "B3" } },
    { id: "C", data: { label: "C" } },
    { id: "Prep", data: { label: "Prep" } },
    { id: "End", type: "target", data: { label: "End" } },
  ],
  edges: [
    { source: "Start", target: "A-1" },
    { source: "Start", target: "A-2" },
    { source: "A-1", target: "j" },
    { source: "A-2", target: "j" },
    { source: "j", target: "B1" },
    { source: "j", target: "B2-1" },
    { source: "j", target: "B3" },
    { source: "B2-1", target: "B2-2" },
    { source: "B1", target: "C" },
    { source: "B2-2", target: "C" },
    { source: "B3", target: "C" },
    { source: "C", target: "Prep" },
    { source: "Prep", target: "End" },
  ],
};

describe("串行节点分支槽位渲染", () => {
  it("串行节点上下落点及辅助线渲染正确", async () => {
    render(
      <div style={{ width: 1200, height: 600 }}>
        <StDag fitView defaultNodes={GRAPH.nodes} defaultEdges={GRAPH.edges}>
          <NodeDropTargets
            active
            createNode={() => ({ id: "x" })}
            enabled={(target, mode) =>
              mode === "insert" && target.kind === "branch-slot" && target.variant === "serial"
            }
          />
        </StDag>
      </div>,
    );

    await expect
      .poll(() => document.querySelectorAll('[data-st-drop-target^="branch:"]').length)
      .toBeGreaterThan(0);

    const pos = (key: string) => {
      const el = document.querySelector<HTMLElement>(`[data-st-drop-target="${key}"]`);
      expect(el, key).not.toBeNull();
      return { left: Number.parseFloat(el!.style.left), top: Number.parseFloat(el!.style.top) };
    };
    const path = (key: string) =>
      document
        .querySelector(`[data-st-drop-target="${key}"]`)
        ?.parentElement?.querySelector("polyline")
        ?.getAttribute("points");

    expect(pos("branch:a:d:0")).toEqual({ left: 680, top: -64 });
    expect(pos("branch:a:d:1")).toEqual({ left: 680, top: 64 });
    expect(path("branch:a:d:0")).toBe("610,0 610,-64 750,-64 750,0");
    expect(path("branch:a:d:1")).toBe("610,0 610,64 750,64 750,0");

    expect(pos("branch:c:t:0")).toEqual({ left: 880, top: -64 });
    expect(pos("branch:c:t:1")).toEqual({ left: 880, top: 64 });
    expect(path("branch:c:t:0")).toBe("810,0 810,-64 950,-64 950,0");
    expect(path("branch:c:t:1")).toBe("810,0 810,64 950,64 950,0");
  });

  it("并行组分支之间的落点及辅助线渲染正确", async () => {
    render(
      <div style={{ width: 1600, height: 600 }}>
        <StDag fitView defaultNodes={COMPLEX.nodes} defaultEdges={COMPLEX.edges}>
          <NodeDropTargets
            active
            createNode={() => ({ id: "x" })}
            enabled={(target, mode) =>
              mode === "insert" && target.kind === "branch-slot" && target.slotRole === "middle"
            }
          />
        </StDag>
      </div>,
    );

    await expect
      .poll(() => document.querySelectorAll('[data-st-drop-target^="branch:"]').length)
      .toBeGreaterThan(0);

    const pos = (key: string) => {
      const el = document.querySelector<HTMLElement>(`[data-st-drop-target="${key}"]`);
      expect(el, key).not.toBeNull();
      return { left: Number.parseFloat(el!.style.left), top: Number.parseFloat(el!.style.top) };
    };
    const path = (key: string) =>
      document
        .querySelector(`[data-st-drop-target="${key}"]`)
        ?.parentElement?.querySelector("polyline")
        ?.getAttribute("points");

    expect(pos("branch:Start:j:1")).toEqual({ left: 360, top: 0 });
    expect(path("branch:Start:j:1")).toBe("200,0 520,0");

    expect(pos("branch:j:C:1")).toEqual({ left: 1020, top: -26 });
    expect(path("branch:j:C:1")).toBe("760,-26 1280,-26");

    expect(pos("branch:j:C:2")).toEqual({ left: 1020, top: 26 });
    expect(path("branch:j:C:2")).toBe("760,26 1280,26");
  });

  it("并行组上下落点及辅助线渲染正确", async () => {
    render(
      <div style={{ width: 1600, height: 600 }}>
        <StDag fitView defaultNodes={COMPLEX.nodes} defaultEdges={COMPLEX.edges}>
          <NodeDropTargets
            active
            createNode={() => ({ id: "x" })}
            enabled={(target, mode) =>
              mode === "insert" &&
              target.kind === "branch-slot" &&
              target.variant === "group" &&
              target.slotRole === "edge"
            }
          />
        </StDag>
      </div>,
    );

    await expect
      .poll(() => document.querySelectorAll('[data-st-drop-target^="branch:"]').length)
      .toBeGreaterThan(0);

    const pos = (key: string) => {
      const el = document.querySelector<HTMLElement>(`[data-st-drop-target="${key}"]`);
      expect(el, key).not.toBeNull();
      return { left: Number.parseFloat(el!.style.left), top: Number.parseFloat(el!.style.top) };
    };
    const path = (key: string) =>
      document
        .querySelector(`[data-st-drop-target="${key}"]`)
        ?.parentElement?.querySelector("polyline")
        ?.getAttribute("points");

    expect(pos("branch:Start:j:0")).toEqual({ left: 360, top: -78 });
    expect(path("branch:Start:j:0")).toBe("200,-26 200,-78 520,-78 520,-26");

    expect(pos("branch:Start:j:2")).toEqual({ left: 360, top: 78 });
    expect(path("branch:Start:j:2")).toBe("200,26 200,78 520,78 520,26");

    expect(pos("branch:j:C:0")).toEqual({ left: 1020, top: -104 });
    expect(path("branch:j:C:0")).toBe("760,-52 760,-104 1280,-104 1280,-52");

    expect(pos("branch:j:C:3")).toEqual({ left: 1020, top: 104 });
    expect(path("branch:j:C:3")).toBe("760,52 760,104 1280,104 1280,52");
  });

  it("扇入扇出节点落点渲染正确", async () => {
    render(
      <div style={{ width: 1600, height: 600 }}>
        <StDag fitView defaultNodes={COMPLEX.nodes} defaultEdges={COMPLEX.edges}>
          <NodeDropTargets
            active
            createNode={() => ({ id: "x" })}
            enabled={(target, mode) =>
              mode === "insert" && (target.kind === "node-in" || target.kind === "node-out")
            }
          />
        </StDag>
      </div>,
    );

    await expect
      .poll(() => document.querySelectorAll('[data-st-drop-target^="node-"]').length)
      .toBeGreaterThan(0);

    const targets = Array.from(document.querySelectorAll<HTMLElement>("[data-st-drop-target]")).map(
      (el) => ({
        key: el.dataset.stDropTarget,
        left: Number.parseFloat(el.style.left),
        top: Number.parseFloat(el.style.top),
      }),
    );
    expect(targets).toEqual([
      { key: "node-out:Start", left: 140, top: 0 },
      { key: "node-out:j", left: 640, top: 0 },
      { key: "node-in:C", left: 1340, top: 0 },
    ]);
    // junction 只保留一个落点，不重复显示
    expect(targets.filter((t) => t.key?.endsWith(":j"))).toEqual([
      { key: "node-out:j", left: 640, top: 0 },
    ]);
  });

  it("边目标落点渲染正确", async () => {
    render(
      <div style={{ width: 1600, height: 600 }}>
        <StDag fitView defaultNodes={COMPLEX.nodes} defaultEdges={COMPLEX.edges}>
          <NodeDropTargets
            active
            createNode={() => ({ id: "x" })}
            enabled={(target, mode) => mode === "insert" && target.kind === "edge"}
          />
        </StDag>
      </div>,
    );

    await expect
      .poll(() => document.querySelectorAll('[data-st-drop-target^="edge:"]').length)
      .toBeGreaterThan(0);

    const targets = Array.from(document.querySelectorAll<HTMLElement>("[data-st-drop-target]")).map(
      (el) => ({
        key: el.dataset.stDropTarget,
        left: Number.parseFloat(el.style.left),
        top: Number.parseFloat(el.style.top),
      }),
    );
    expect(targets).toEqual([
      { key: "edge:Start->A-1", left: 260, top: -26 },
      { key: "edge:Start->A-2", left: 260, top: 26 },
      { key: "edge:A-1->j", left: 460, top: -26 },
      { key: "edge:A-2->j", left: 460, top: 26 },
      { key: "edge:j->B1", left: 820, top: -52 },
      { key: "edge:j->B2-1", left: 820, top: 0 },
      { key: "edge:j->B3", left: 820, top: 52 },
      { key: "edge:B2-1->B2-2", left: 1020, top: 0 },
      { key: "edge:B1->C", left: 1120, top: -52 },
      { key: "edge:B2-2->C", left: 1220, top: 0 },
      { key: "edge:B3->C", left: 1120, top: 52 },
      { key: "edge:C->Prep", left: 1540, top: 0 },
      { key: "edge:Prep->End", left: 1740, top: 0 },
    ]);
  });

  it("1入多出锚点的串行槽位坐标正确", async () => {
    const fanOut: StDagGraph = {
      nodes: [
        { id: "s", type: "source", data: { label: "s" }, width: 120, height: 40 },
        { id: "a", data: { label: "a" }, width: 120, height: 40 },
        { id: "b", data: { label: "b" }, width: 120, height: 40 },
        { id: "c", data: { label: "c" }, width: 120, height: 40 },
        { id: "t", type: "target", data: { label: "t" }, width: 120, height: 40 },
      ],
      edges: [
        { source: "s", target: "a" },
        { source: "a", target: "b" },
        { source: "a", target: "c" },
        { source: "b", target: "t" },
        { source: "c", target: "t" },
      ],
    };
    render(
      <div style={{ width: 1200, height: 600 }}>
        <StDag fitView defaultNodes={fanOut.nodes} defaultEdges={fanOut.edges}>
          <NodeDropTargets
            active
            createNode={() => ({ id: "x" })}
            enabled={(target, mode) =>
              mode === "insert" && target.kind === "branch-slot" && target.variant === "serial"
            }
          />
        </StDag>
      </div>,
    );

    await expect
      .poll(() => document.querySelectorAll('[data-st-drop-target^="branch:"]').length)
      .toBeGreaterThan(0);

    const pos = (key: string) => {
      const el = document.querySelector<HTMLElement>(`[data-st-drop-target="${key}"]`);
      expect(el, key).not.toBeNull();
      return { left: Number.parseFloat(el!.style.left), top: Number.parseFloat(el!.style.top) };
    };
    const path = (key: string) =>
      document
        .querySelector(`[data-st-drop-target="${key}"]`)
        ?.parentElement?.querySelector("polyline")
        ?.getAttribute("points");

    expect(pos("branch:s:b:0")).toEqual({ left: 300, top: -64 });
    expect(pos("branch:s:b:1")).toEqual({ left: 300, top: 64 });
    expect(path("branch:s:b:0")).toBe("210,0 210,-64 390,-64 390,0");
    expect(path("branch:s:b:1")).toBe("210,0 210,64 390,64 390,0");
  });

  it("TB 方向落点坐标正确", async () => {
    const fanOut: StDagGraph = {
      nodes: [
        { id: "s", type: "source", data: { label: "s" }, width: 120, height: 40 },
        { id: "a", data: { label: "a" }, width: 120, height: 40 },
        { id: "b", data: { label: "b" }, width: 120, height: 40 },
        { id: "c", data: { label: "c" }, width: 120, height: 40 },
        { id: "t", type: "target", data: { label: "t" }, width: 120, height: 40 },
      ],
      edges: [
        { source: "s", target: "a" },
        { source: "a", target: "b" },
        { source: "a", target: "c" },
        { source: "b", target: "t" },
        { source: "c", target: "t" },
      ],
    };
    render(
      <div style={{ width: 1200, height: 800 }}>
        <StDag fitView defaultNodes={fanOut.nodes} defaultEdges={fanOut.edges} direction="TB">
          <NodeDropTargets
            active
            enabled={["serial", "branch-edge", "branch-middle"]}
            createNode={() => ({ id: "x" })}
          />
        </StDag>
      </div>,
    );

    await expect
      .poll(() => document.querySelectorAll("[data-st-drop-target]").length)
      .toBeGreaterThan(0);

    const pos = (key: string) => {
      const el = document.querySelector<HTMLElement>(`[data-st-drop-target="${key}"]`);
      expect(el, key).not.toBeNull();
      return { left: Number.parseFloat(el!.style.left), top: Number.parseFloat(el!.style.top) };
    };
    const path = (key: string) =>
      document
        .querySelector(`[data-st-drop-target="${key}"]`)
        ?.parentElement?.querySelector("polyline")
        ?.getAttribute("points");

    // node-in/out
    expect(pos("node-out:a")).toEqual({ left: 0, top: 260 });
    expect(pos("node-in:t")).toEqual({ left: 0, top: 660 });
    // edge
    expect(pos("edge:s->a")).toEqual({ left: 0, top: 100 });
    expect(pos("edge:a->b")).toEqual({ left: -68, top: 380 });
    // 串行锚点槽位（a: 1入2出）
    expect(pos("branch:s:b:0")).toEqual({ left: -64, top: 180 });
    expect(path("branch:s:b:0")).toBe("0,130 -64,130 -64,230 0,230");
    // 并行组边缘槽位
    expect(pos("branch:a:t:0")).toEqual({ left: -204, top: 460 });
    expect(path("branch:a:t:0")).toBe("-68,320 -204,320 -204,600 -68,600");
  });

  it("1入多出锚点并行化后 junction 不产生重复落点", async () => {
    const fanOut: StDagGraph = {
      nodes: [
        { id: "s", type: "source", data: { label: "s" }, width: 120, height: 40 },
        { id: "a", data: { label: "a" }, width: 120, height: 40 },
        { id: "b", data: { label: "b" }, width: 120, height: 40 },
        { id: "c", data: { label: "c" }, width: 120, height: 40 },
        { id: "t", type: "target", data: { label: "t" }, width: 120, height: 40 },
      ],
      edges: [
        { source: "s", target: "a" },
        { source: "a", target: "b" },
        { source: "a", target: "c" },
        { source: "b", target: "t" },
        { source: "c", target: "t" },
      ],
    };
    let handle: StDagHandle | null = null;
    render(
      <div style={{ width: 1200, height: 600 }}>
        <StDag
          fitView
          defaultNodes={fanOut.nodes}
          defaultEdges={fanOut.edges}
          ref={(value) => {
            handle = value;
          }}
        >
          <NodeDropTargets
            active
            createNode={() => ({ id: "x" })}
            enabled={(target, mode) =>
              mode === "insert" && (target.kind === "node-in" || target.kind === "node-out")
            }
          />
        </StDag>
      </div>,
    );

    await expect.poll(() => handle).not.toBeNull();
    const result = await handle!.insertNodeParallelToNode(
      "a",
      { id: "x", width: 120, height: 40 },
      1,
    );
    if (!result.ok) throw new Error(result.code + ": " + result.reason);

    await expect
      .poll(() =>
        Array.from(document.querySelectorAll<HTMLElement>("[data-st-drop-target]")).map(
          (el) => el.dataset.stDropTarget,
        ),
      )
      .toContain("node-out:__st_dag_junction_1");

    const targets = Array.from(document.querySelectorAll<HTMLElement>("[data-st-drop-target]")).map(
      (el) => ({
        key: el.dataset.stDropTarget,
        left: Number.parseFloat(el.style.left),
        top: Number.parseFloat(el.style.top),
      }),
    );
    expect(targets.filter((t) => t.key?.includes(":__st_dag_junction_"))).toHaveLength(1);
    expect(targets.filter((t) => t.key?.includes(":__st_dag_junction_"))[0]?.key).toBe(
      "node-out:__st_dag_junction_1",
    );
  });
});
