import { render } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";
import EdgeRenderer from "../EdgeRenderer.tsx";
import {
  makeContextValue,
  withContext,
} from "../../additional-components/__tests__/context-fixture.tsx";

const edges = [
  { id: "s->a", source: "s", target: "a" },
  { id: "s->b", source: "s", target: "b" },
];

const routes = new Map([
  [
    "s->a",
    [
      { x: 0, y: 0 },
      { x: 100, y: 0 },
    ],
  ],
  [
    "s->b",
    [
      { x: 0, y: 0 },
      { x: 100, y: 100 },
    ],
  ],
]);

describe("EdgeRenderer", () => {
  it("渲染结构段与边，并应用 edgeStates/默认状态", () => {
    const { container } = render(
      withContext(
        makeContextValue(),
        <EdgeRenderer />,
        {},
        {
          graph: { nodes: [], edges },
          edgeStates: { "s->a": "success" },
          certifiedLayout: {
            positions: new Map(),
            routes,
            structuralRoutes: [
              [
                { x: 0, y: 0 },
                { x: 10, y: 0 },
              ],
            ],
            status: { certified: true },
          },
        },
      ),
    );
    const structural = container.querySelectorAll("path.st__edge-path");
    // 1 structural + 2 edges = 3 visible paths (plus 2 interaction paths)
    expect(container.querySelector('[data-edge-id="s->a"]')?.getAttribute("data-edge-state")).toBe(
      "success",
    );
    expect(container.querySelector('[data-edge-id="s->b"]')?.getAttribute("data-edge-state")).toBe(
      "default",
    );
    expect(structural.length).toBe(3);
  });

  it("缺少路由或点不足的边不渲染", () => {
    const { container } = render(
      withContext(
        makeContextValue(),
        <EdgeRenderer />,
        {},
        {
          graph: {
            nodes: [],
            edges: [
              { id: "x", source: "a", target: "b" },
              { id: "y", source: "a", target: "c" },
            ],
          },
          certifiedLayout: {
            positions: new Map(),
            routes: new Map([
              ["x", [{ x: 0, y: 0 }]],
              [
                "y",
                [
                  { x: 0, y: 0 },
                  { x: 1, y: 1 },
                ],
              ],
            ]),
            status: { certified: true },
          },
        },
      ),
    );
    expect(container.querySelector('[data-edge-id="x"]')).toBeNull();
    expect(container.querySelector('[data-edge-id="y"]')).toBeTruthy();
  });
});
