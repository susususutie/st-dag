import { render } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";
import Background from "../Background.tsx";
import { makeContextValue, withContext } from "./context-fixture.tsx";

describe("Background", () => {
  it("默认渲染随视口缩放的圆点背景", () => {
    const { container, rerender } = render(withContext(makeContextValue(), <Background />));
    const background = container.querySelector<HTMLElement>(".st__background");

    expect(background?.dataset.variant).toBe("dots");
    expect(background?.style.backgroundImage).toContain("radial-gradient");
    expect(background?.style.backgroundSize).toBe("20px 20px");

    rerender(withContext(makeContextValue({ viewport: { x: 10, y: 5, zoom: 2 } }), <Background />));
    expect(background?.style.backgroundSize).toBe("40px 40px");
    expect(background?.style.backgroundPosition).toBe("10px 5px");
  });

  it("支持网格背景与自定义间距", () => {
    const { container } = render(
      withContext(makeContextValue(), <Background variant="grid" gap={40} size={2} />),
    );
    const background = container.querySelector<HTMLElement>(".st__background");

    expect(background?.dataset.variant).toBe("grid");
    expect(background?.style.backgroundImage).toContain("linear-gradient");
    expect(background?.style.backgroundSize).toBe("40px 40px");
  });

  it("颜色未传时以默认色生成 CSS 变量", () => {
    const { container } = render(withContext(makeContextValue(), <Background />));
    const background = container.querySelector<HTMLElement>(".st__background");

    expect(background?.style.getPropertyValue("--st-background-foreground")).toBe("#d4d4d8");
    expect(background?.style.getPropertyValue("--st-background")).toBe("transparent");
  });

  it("color 写入统一的前景色变量，dots 与 grid 共用", () => {
    const { container, rerender } = render(
      withContext(makeContextValue(), <Background color="#ff0000" />),
    );
    const getBackground = () => container.querySelector<HTMLElement>(".st__background");

    expect(getBackground()?.style.getPropertyValue("--st-background-foreground")).toBe("#ff0000");
    expect(getBackground()?.style.backgroundImage).toContain("var(--st-background-foreground)");

    rerender(withContext(makeContextValue(), <Background variant="grid" color="#00ff00" />));
    expect(getBackground()?.style.getPropertyValue("--st-background-foreground")).toBe("#00ff00");
    expect(getBackground()?.style.backgroundImage).toContain("var(--st-background-foreground)");
  });

  it("backgroundColor 写入底色变量", () => {
    const { container } = render(
      withContext(makeContextValue(), <Background backgroundColor="#123456" />),
    );
    const background = container.querySelector<HTMLElement>(".st__background");

    expect(background?.style.getPropertyValue("--st-background")).toBe("#123456");
  });
});
