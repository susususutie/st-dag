import { render, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";
import OverlayPortal from "../components/OverlayPortal.tsx";
import StDag from "../container/StDag.tsx";
import type { Edge, Node } from "../types/st.ts";
import "../styles/style.css";

const nodes: Node[] = [
  { id: "s", width: 100, height: 40 },
  { id: "t", width: 100, height: 40 },
];
const edges: Edge[] = [{ source: "s", target: "t" }];

describe("OverlayPortal 层级（真实浏览器）", () => {
  it("覆盖层内容压在节点之上，命中测试命中覆盖层", async () => {
    const { container } = render(
      <StDag nodes={nodes} edges={edges} width={800} height={400}>
        <OverlayPortal>
          <div data-testid="overlay-content" style={{ position: "absolute", inset: 0 }} />
        </OverlayPortal>
      </StDag>,
    );
    await waitFor(() => expect(container.querySelector('[data-node-id="s"]')).toBeTruthy());

    const overlay = container.querySelector<HTMLElement>('[data-testid="overlay-content"]');
    await waitFor(() => expect(overlay).toBeTruthy());
    const node = container.querySelector<HTMLElement>('[data-node-id="s"]')!;
    const rect = node.getBoundingClientRect();
    const hit = document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2);
    expect(hit).toBe(overlay);
  });
});
