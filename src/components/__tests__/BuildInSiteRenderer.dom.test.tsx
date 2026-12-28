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
  it("渲染内切圆与圆内十字、定位、整体状态与激活态", () => {
    const { container, rerender } = render(
      <BuildInSiteRenderer site={site} size={28} active={false} />,
    );
    const marker = container.querySelector<HTMLElement>('[data-st-drop-target="main:a->b"]')!;
    expect(marker.className).toBe("st__site--default");
    expect(marker.dataset.mode).toBe("move");
    expect(marker.dataset.kind).toBe("main");
    expect(marker.dataset.active).toBe("false");
    expect(marker.style.left).toBe("100px");
    expect(marker.style.top).toBe("20px");

    const svg = marker.querySelector("svg")!;
    expect(svg.getAttribute("viewBox")).toBe("0 0 24 24");
    const circle = svg.querySelector("circle")!;
    expect(circle.getAttribute("cx")).toBe("12");
    expect(circle.getAttribute("cy")).toBe("12");
    expect(circle.getAttribute("r")).toBe("11.25");
    expect(svg.querySelector("path")?.getAttribute("d")).toBe("M12 7v10M7 12h10");

    rerender(<BuildInSiteRenderer site={site} size={28} active />);
    expect(marker.dataset.active).toBe("true");
  });
});
