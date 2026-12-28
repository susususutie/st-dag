import { Component, type ReactNode } from "react";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { useStDagContext } from "../StDagContext.tsx";
import {
  makeContextValue,
  withContext,
} from "../../additional-components/__tests__/context-fixture.tsx";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

function Probe() {
  const { viewport } = useStDagContext();
  return <div>{viewport.zoom}</div>;
}

class ErrorBoundary extends Component<{ children: ReactNode }, { message: string | null }> {
  state = { message: null };

  static getDerivedStateFromError(error: unknown) {
    return { message: error instanceof Error ? error.message : String(error) };
  }

  render() {
    return this.state.message ? (
      <div data-testid="probe-error">{this.state.message}</div>
    ) : (
      this.props.children
    );
  }
}

describe("useStDagContext", () => {
  it("缺少 Provider 时抛出明确错误", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    render(
      <ErrorBoundary>
        <Probe />
      </ErrorBoundary>,
    );

    expect(screen.getByTestId("probe-error").textContent).toContain("内部使用");
  });

  it("Provider 内返回当前上下文", () => {
    render(withContext(makeContextValue({ viewport: { x: 0, y: 0, zoom: 1.5 } }), <Probe />));

    expect(screen.getByText("1.5")).toBeTruthy();
  });
});
