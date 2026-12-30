import { render } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";
import BuildInSiteRenderer from "../BuildInSiteRenderer.tsx";
import type { Site } from "../../types/canvas.ts";

const site: Site = {
  key: "main:a->b",
  kind: "main",
  endpoints: { from: "a", to: "b" },
  relation: { edgeIds: ["a->b"], scope: "edge" },
  point: { x: 100, y: 20 },
};

describe("BuildInSiteRenderer", () => {
  it("渲染内切圆与圆内十字及激活态", () => {
    const { container, rerender } = render(<BuildInSiteRenderer site={site} active={false} />);
    const marker = container.querySelector<HTMLElement>(".st__site--default")!;
    expect(marker.dataset.active).toBe("false");
    const svg = marker.querySelector("svg")!;
    expect(svg.getAttribute("viewBox")).toBe("0 0 24 24");
    const circle = svg.querySelector("circle")!;
    expect(circle.getAttribute("cx")).toBe("12");
    expect(circle.getAttribute("cy")).toBe("12");
    expect(circle.getAttribute("r")).toBe("11.25");
    expect(svg.querySelector("path")?.getAttribute("d")).toBe("M12 7v10M7 12h10");

    rerender(<BuildInSiteRenderer site={site} active />);
    expect(marker.dataset.active).toBe("true");
  });
});
