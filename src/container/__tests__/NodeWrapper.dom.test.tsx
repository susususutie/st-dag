import { fireEvent, render } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import NodeWrapper from "../../components/NodeWrapper.tsx";
import type { StDagNodeProps } from "../../types/canvas.ts";
import type { StDagNode, StDagNodeStructure } from "../../types/st.ts";

const structure: StDagNodeStructure = {
  parallel: false,
  branchCount: 0,
  branchIndex: null,
  branchSize: null,
  isSource: false,
  isTarget: false,
  interactive: true,
};

function makeNode(overrides: Partial<StDagNode> = {}): StDagNode {
  return { id: "a", type: "default", data: { label: "A" }, width: 100, height: 40, ...overrides };
}

function renderNode(opts: {
  node?: Partial<StDagNode>;
  position?: { x: number; y: number } | undefined;
  selected?: boolean;
  deletable?: boolean;
  movable?: boolean;
  dragSource?: StDagNodeProps["dragSource"];
  onSelect?: (id: string) => void;
  onMeasure?: (id: string, size: { width: number; height: number }) => void;
  onDelete?: (id: string) => Promise<any>;
  NodeComponent?: (props: StDagNodeProps) => any;
}) {
  const onSelect = opts.onSelect ?? vi.fn();
  const onMeasure = opts.onMeasure ?? vi.fn();
  const onDelete =
    opts.onDelete ?? vi.fn(async () => ({ ok: true as const, graph: { nodes: [], edges: [] } }));
  const NodeComponent =
    opts.NodeComponent ??
    ((props: StDagNodeProps) => (
      <div>
        <span data-testid="label">
          {typeof props.data.label === "string" ? props.data.label : ""}
        </span>
        <button data-testid="inner-btn" type="button">
          inner
        </button>
        <button data-testid="delete-btn" type="button" onClick={() => void props.deleteNode()}>
          x
        </button>
        <span data-testid="flags">{`${props.selected}|${props.deletable}|${props.movable}|${props.dragSource}`}</span>
      </div>
    ));
  const result = render(
    <NodeWrapper
      node={makeNode(opts.node)}
      NodeComponent={NodeComponent}
      position={"position" in opts ? opts.position : { x: 10, y: 20 }}
      selected={opts.selected ?? false}
      deletable={opts.deletable ?? false}
      movable={opts.movable ?? false}
      dragSource={opts.dragSource ?? "node"}
      structure={structure}
      onSelect={onSelect}
      onMeasure={onMeasure}
      onDelete={onDelete}
    />,
  );
  const el = result.container.querySelector("[data-node-id='a']") as HTMLDivElement;
  return { ...result, el, onSelect, onMeasure, onDelete };
}

beforeEach(() => {
  // NodeWrapper 依赖 ResizeObserver
  (globalThis as any).ResizeObserver = class {
    observe() {}
    disconnect() {}
  };
});

describe("NodeWrapper", () => {
  it("已定位节点渲染位置/尺寸/类型 class 与可见性", () => {
    const { el, container } = renderNode({
      position: { x: 10, y: 20 },
      node: { type: "My Node!" },
    });
    expect(el.style.transform).toBe("translate(10px, 20px)");
    expect(el.style.visibility).toBe("visible");
    expect(el.style.width).toBe("100px");
    expect(el.style.height).toBe("40px");
    expect(el.className).toContain("st__node--My-Node-");
    expect(container.querySelector('[data-testid="label"]')?.textContent).toBe("A");
  });

  it("未定位节点隐藏且 transform 回退到 0,0", () => {
    const { el } = renderNode({ position: undefined });
    expect(el.style.visibility).toBe("hidden");
    expect(el.style.transform).toBe("translate(0px, 0px)");
  });

  it("interactive=false：不可选中/不可拖拽/无点击回调", () => {
    const { el, onSelect, container } = renderNode({
      node: { interactive: false },
      selected: true,
    });
    expect(el.getAttribute("data-interactive")).toBe("false");
    expect(el.getAttribute("data-selected")).toBe("false");
    expect(el.getAttribute("aria-hidden")).toBe("true");
    expect(el.style.pointerEvents).toBe("none");
    fireEvent.click(el);
    expect(onSelect).not.toHaveBeenCalled();
    expect(container.querySelector('[data-testid="flags"]')?.textContent).toBe(
      "false|false|false|node",
    );
  });

  it("interactive=true：点击选中，点内部按钮不触发选中", () => {
    const { el, onSelect, container } = renderNode({
      selected: false,
      deletable: true,
      movable: true,
    });
    expect(el.getAttribute("data-selected")).toBe("false");
    fireEvent.click(el);
    expect(onSelect).toHaveBeenCalledWith("a");
    (onSelect as ReturnType<typeof vi.fn>).mockClear();
    fireEvent.click(container.querySelector('[data-testid="inner-btn"]')!);
    expect(onSelect).not.toHaveBeenCalled();
  });

  it("dragSource=node 且 movable+interactive 时整节点可拖拽", () => {
    const { el } = renderNode({
      dragSource: "node",
      movable: true,
      deletable: false,
      selected: true,
    });
    expect(el.getAttribute("data-draggable")).toBe("true");
    expect(el.getAttribute("draggable")).toBe("true");
    expect(el.getAttribute("data-selected")).toBe("true");
  });

  it("dragSource=handle 或不可移动时不作为整节点拖拽源", () => {
    const a = renderNode({ dragSource: "handle", movable: true });
    expect(a.el.getAttribute("data-draggable")).toBe("false");
    const b = renderNode({ dragSource: "node", movable: false });
    expect(b.el.getAttribute("data-draggable")).toBe("false");
  });

  it("deleteNode 透传给 NodeComponent", async () => {
    const onDelete = vi.fn(async () => ({ ok: true as const, graph: { nodes: [], edges: [] } }));
    const { container } = renderNode({ onDelete, deletable: true });
    fireEvent.click(container.querySelector('[data-testid="delete-btn"]')!);
    expect(onDelete).toHaveBeenCalledWith("a");
  });
});
