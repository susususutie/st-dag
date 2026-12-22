import { defineConfig } from "vite-plus";
import { playwright } from "vite-plus/test/browser-playwright";

export default defineConfig({
  staged: {
    "*": "vp check --fix",
  },
  test: {
    projects: [
      {
        test: {
          name: "node",
          include: ["src/**/*.node.{test,spec}.{ts,tsx}"],
          environment: "node",
        },
      },
      {
        test: {
          name: "dom",
          include: ["src/**/*.dom.{test,spec}.{ts,tsx}"],
          environment: "happy-dom",
          setupFiles: ["src/test/setup-dom.ts"],
        },
      },
      {
        test: {
          name: "browser",
          include: ["src/**/*.browser.{test,spec}.{ts,tsx}"],
          setupFiles: ["src/test/setup-dom.ts"],
          browser: {
            enabled: true,
            headless: true,
            // 本地复用已安装的 Chrome；CI 由工作流安装 Playwright Chromium
            provider: playwright(process.env.CI ? {} : { launchOptions: { channel: "chrome" } }),
            instances: [{ browser: "chromium" }],
          },
        },
      },
    ],
  },
  pack: {
    dts: {
      generator: "tsgo",
    },
  },
  lint: {
    options: {
      typeAware: true,
      typeCheck: true,
    },
  },
  fmt: {},
});
