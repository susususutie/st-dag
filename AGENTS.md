<!--VITE PLUS START-->

# Using Vite+, the Unified Toolchain for the Web

This project is using Vite+, a unified toolchain built on top of Vite, Rolldown, Vitest, tsdown, Oxlint, Oxfmt, and Vite Task. Vite+ wraps runtime management, package management, and frontend tooling in a single global CLI called `vp`. Vite+ is distinct from Vite, and it invokes Vite through `vp dev` and `vp build`. Run `vp help` to print a list of commands and `vp <command> --help` for information about a specific command.

Docs are local at `node_modules/vite-plus/docs` or online at https://viteplus.dev/guide/.

## Built-in Commands vs Scripts

`vp <name>` runs a built-in command. `vp run <name>` runs a `package.json` script or a `vite.config.ts` task. Scripts cannot overwrite built-ins, so `vp dev` and `vp run dev` may do different things. Check `package.json` and `vite.config.ts` first, and run `vp run <name>` when the project defines a script or task with that name.

## Running Scripts

Run TypeScript and JavaScript files with `vpx <file>`, for example `vpx ./scripts/seed.ts --dry-run`. It handles enums, decorators, JSX, and tsconfig `paths`, so do not add `tsx` or `ts-node` to run scripts. `vpx --watch <file>` reruns the file when a file it uses changes, in place of `tsx watch`. `vp node <file>` runs plain Node.js.

## Tool Versions

Run `vp toolchain` to show versions and relationships in the active Vite+
release. Add a tool name to select part of the graph. For example, run
`vp toolchain vite`. Use `--global` to ignore the local `vite-plus` package. Use
`vp why <package>` to show the package-manager dependency graph.

## Review Checklist

- [ ] Run `vp install` after pulling remote changes and before getting started.
- [ ] Run `vp check` and `vp test` to format, lint, type check and test changes.
- [ ] Check if there are `vite.config.ts` tasks or `package.json` scripts necessary for validation, run via `vp run <script>`.
- [ ] If setup, runtime, or package-manager behavior looks wrong, run `vp env doctor` and include its output when asking for help.

<!--VITE PLUS END-->

## playground

1. 示例代码需要尽可能简约，除了应用示例中复杂示例，其余一个示例只演示一个功能，不要堆砌无关功能。

## 测试分层

1. 以表现/行为测试为主，不测内部实现细节。测试优先级：`*.browser.test.ts(x)`（真实浏览器，最多）> `*.dom.test.ts(x)`（happy-dom，其次）> `*.node.test.ts(x)`（node，很少，仅复杂函数需要）；能在 browser/dom 证明的行为，不再用 node 重复证明。
2. 按运行环境用文件名后缀分层，测试放 `__tests__/`：
   - `*.browser.test.ts(x)`：Playwright 真实浏览器。用于画布真实布局/几何（`getBoundingClientRect`、尺寸、CSS 计算结果）、拖拽坐标、分支槽位等依赖真实盒模型的断言；也是画布能力的首选测试层。
   - `*.dom.test.ts(x)`：`happy-dom`。用于组件渲染、事件、ref/context/portal、文本/属性断言；不依赖真实盒模型尺寸。
   - `*.node.test.ts(x)`：node。仅在纯逻辑无法通过 UI 行为稳定观测且确有价值时少量使用。
3. `__tests__/` 最多放在 `src/` 的一级目录下（如 `src/utils/__tests__`、`src/components/__tests__`）；嵌套子目录（如 `src/utils/layout/`）不再单独建 `__tests__/`，对应测试放到所属一级目录的 `__tests__/` 中。其中`*.browser.test.ts(x)`测试全部放在`src/__tests__`中。
4. 覆盖要求（按能力针对性覆盖，不凑数、不简单重复；一种情况一个测试，多种情况按本质能力归类）：
   - UI 组件：每个组件有对应 dom 测试，覆盖所有 props 及其有意义的取值组合（不是笛卡尔积堆砌）。
   - 画布能力：对应 demo/实际能力补 browser 测试，覆盖功能及有意义的功能组合。
   - 画布布局：browser 测试覆盖从简单到复杂的真实布局，至少包含单串行、单个并行、串行+并行混合、多个并行组、复杂嵌套等典型场景。
5. dom 层使用 `happy-dom`；遇到 happy-dom 缺口导致的失败，不打补丁硬撑，按原因分流：测试写法问题就修，环境缺口就升到 browser。不要在 dom 层 mock `getBoundingClientRect` 冒充布局正确性。
6. 以后功能开发必须遵守以上分层与覆盖要求，并在同一改动中同步补充对应测试。
7. browser 测试（`*.browser.test.ts(x)`）一个文件只允许一个顶层 `describe`，且 `describe` 内不再嵌套 `describe`；多组场景拆文件，便于按“测试文件/用例名”组织截图产物。node/dom 测试不受此限制。
8. browser 测试默认使用 `1920×1080` ；常规画布直接截图；超出视口的超大画布由 `saveScreenshot()` 自动回退为临时撑大测试 iframe 并冻结元素尺寸后截图。同一用例内多次调用时第一次不带后缀，第二次起以 `-2`、`-3` 序号后缀区分。
