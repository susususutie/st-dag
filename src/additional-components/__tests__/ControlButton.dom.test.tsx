import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";
import ControlButton from "../ControlButton.tsx";

describe("ControlButton", () => {
  it("默认 type=button，title 同步为 aria-label", () => {
    render(<ControlButton title="放大">+</ControlButton>);
    const btn = screen.getByRole("button", { name: "放大" });
    expect(btn.getAttribute("type")).toBe("button");
    expect(btn.getAttribute("title")).toBe("放大");
    expect(btn.textContent).toBe("+");
  });

  it("显式 aria-label 优先于 title；支持 type/disabled/onClick", () => {
    const onClick = vi.fn();
    render(
      <ControlButton title="缩小" aria-label="缩小画布" type="submit" disabled onClick={onClick}>
        -
      </ControlButton>,
    );
    const btn = screen.getByRole("button", { name: "缩小画布" });
    expect(btn.getAttribute("type")).toBe("submit");
    expect((btn as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(btn);
    expect(onClick).not.toHaveBeenCalled();
  });

  it("未传 title/aria-label 时仍是可渲染按钮", () => {
    const { container } = render(<ControlButton>ok</ControlButton>);
    const btn = container.querySelector("button");
    expect(btn).toBeTruthy();
    expect(btn?.getAttribute("aria-label")).toBeNull();
  });
});
