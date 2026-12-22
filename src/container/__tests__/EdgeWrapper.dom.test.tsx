import { render } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";
import EdgeWrapper from "../../components/EdgeWrapper.tsx";

function renderEdge(points: { x: number; y: number }[], state = "default") {
  return render(
    <svg>
      <EdgeWrapper id="a->b" edge={{ source: "a", target: "b" }} points={points} state={state} />
    </svg>,
  );
}

describe("EdgeWrapper", () => {
  it("渲染边数据属性与两条路径", () => {
    const { container } = renderEdge(
      [
        { x: 0, y: 0 },
        { x: 100, y: 0 },
      ],
      "success",
    );
    const g = container.querySelector('g[data-edge-id="a->b"]');
    expect(g?.getAttribute("data-edge-source")).toBe("a");
    expect(g?.getAttribute("data-edge-target")).toBe("b");
    expect(g?.getAttribute("data-edge-state")).toBe("success");
    const paths = container.querySelectorAll('g[data-edge-id="a->b"] path');
    expect(paths.length).toBe(2);
    expect(paths[0].getAttribute("d")).toBe("M0 0L100 0");
    expect(paths[1].getAttribute("d")).toBe("M0 0L100 0");
  });

  it("空点集时路径为空", () => {
    const { container } = renderEdge([], "default");
    const paths = container.querySelectorAll("path");
    expect(paths[0].getAttribute("d")).toBe("");
  });
});
