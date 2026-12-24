import { expect } from "vite-plus/test";
import { waitFor } from "@testing-library/react";

const screenshotIndexes = new Map<string, number>();

export interface SaveScreenshotOptions {
  /** 截图目标选择器，默认画布根元素 */
  selector?: string;
  /** 直接指定截图目标，优先于 selector */
  element?: HTMLElement;
}

export async function saveScreenshot(name?: string, options: SaveScreenshotOptions = {}) {
  const state = expect.getState() as { currentTestName?: string; testPath?: string };
  const file =
    state.testPath
      ?.split("/")
      .pop()
      ?.replace(/\.(browser|dom|node)\.test\.[tj]sx?$/, "") ?? "unknown";
  const testKey = `${state.testPath ?? ""}::${state.currentTestName ?? ""}`;
  const index = (screenshotIndexes.get(testKey) ?? 0) + 1;
  screenshotIndexes.set(testKey, index);
  const caseName = name ?? state.currentTestName ?? "screenshot";
  const parts = caseName.split(" > ");
  const shortName = parts.length > 1 ? parts.slice(1).join("-") : caseName;
  const safe = (value: string) =>
    value.replace(/[^a-zA-Z0-9\u4e00-\u9fa5._-]+/g, "-").replace(/^-|-$/g, "");
  // vitest/browser 是 browser runner 注入的虚拟模块，项目未直装其类型包
  // @ts-expect-error 虚拟模块类型在此项目解析不到
  const { page } = (await import("vitest/browser")) as {
    page: {
      screenshot: (options: { path: string; element: Element }) => Promise<unknown>;
    };
  };
  // 路径相对测试文件目录（src/__tests__）解析，回到项目根目录下的 .vitest/screenshots/
  // 只截取画布元素本身而非整屏；常规画布在默认大视口内直接截图，
  // 仅超出视口的超大画布才临时把测试 iframe 撑到元素完整范围，
  // 并冻结画布尺寸防止 iframe 视口变化触发布局重排
  const target =
    options.element ??
    document.querySelector<HTMLElement>(options.selector ?? '[data-testid="st-dag"]');
  if (!target) throw new Error("找不到画布截图目标元素");
  const frame = window.frameElement as HTMLIFrameElement | null;
  let restore: (() => void) | undefined;
  if (frame) {
    const rect = target.getBoundingClientRect();
    const width = Math.max(window.innerWidth, Math.ceil(rect.right));
    const height = Math.max(window.innerHeight, Math.ceil(rect.bottom));
    if (width > window.innerWidth || height > window.innerHeight) {
      const previous = {
        frameWidth: frame.style.width,
        frameHeight: frame.style.height,
        targetWidth: target.style.width,
        targetHeight: target.style.height,
      };
      const computed = getComputedStyle(target);
      target.style.width = computed.width;
      target.style.height = computed.height;
      frame.style.width = `${width}px`;
      frame.style.height = `${height}px`;
      restore = () => {
        frame.style.width = previous.frameWidth;
        frame.style.height = previous.frameHeight;
        target.style.width = previous.targetWidth;
        target.style.height = previous.targetHeight;
      };
    }
  }
  try {
    const suffix = index === 1 ? "" : `-${index}`;
    await page.screenshot({
      element: target,
      path: `../../.vitest/screenshots/${safe(file)}/${safe(shortName)}${suffix}.png`,
    });
  } finally {
    restore?.();
  }
}

export async function waitFitView() {
  await waitFor(() => {
    const vp = document.querySelector<HTMLElement>(".st__viewport");
    expect(vp?.style.transform).not.toBe("translate(0px, 0px) scale(1)");
  });
}
