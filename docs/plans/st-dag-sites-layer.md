# st-dag SitesLayer 统一设计（计划）

> 状态：已确认并进入实现。

## 目标

- `Viewport` 内始终只挂载唯一一个 `SitesLayer`（组件改名自 `DragSitesLayer`，不再由业务侧手动挂载）。
- 移除 `dropSites`，统一为一套 `sites` 配置。
- 点位层只做“启用 → 过滤 → 渲染”，不感知 node-move / insert 等业务模式。
- 节点移动复用同一套站点能力：`enable: "node-move"` 预设启用 + 预设叠加按被移动节点过滤 + 预设拖拽提交逻辑。
- 点位命中与 NodeGhost 尺寸解耦，不再依赖配置尺寸计算命中区域。

## 已确认 API

```ts
type PresetFilter = "serial" | "branch-edge" | "branch-middle";

type SitesFilter =
  | PresetFilter
  | PresetFilter[]
  | ((site: Site, context: SitesFilterContext) => boolean);

type SitesEnable = boolean | "node-move";

interface SitesOptions {
  enable?: SitesEnable;
  filter?: SitesFilter;
  renderSite?: (site: Site, state: { active: boolean }) => ReactNode;
  site?: SitesStyleOptions["site"];
  line?: SitesStyleOptions["line"];
  onSiteClick?: (site: Site) => void;
}

// StDagProps
sites?: false | SitesOptions;
```

要点：

- `sites.enable` 只控制是否启用/渲染。
- `sites.filter` 控制渲染哪些点位，支持单个 preset、preset 数组或自定义函数；不提供 `"all"` preset，全部类型用 `["serial", "branch-edge", "branch-middle"]` 表达。
- 移除公开 `size` 配置，`renderSite` 的 `state` 只保留 `{ active }`。
- `sites={false}` 等价于 `sites={{ enable: false }}`。
- 样式配置直接放在 `sites.site` / `sites.line`，不再有 `options` 中间层。

## 默认行为

只保留 `movable` 开启时的以下隐式默认：

| 条件                                    | 默认值                                        |
| --------------------------------------- | --------------------------------------------- |
| `movable` 开启且 `sites` 未传或为空对象 | `{ enable: "node-move", filter: ["serial"] }` |
| `movable` 开启且 `sites.enable` 为空    | 补 `"node-move"`                              |
| `movable` 开启且 `sites.filter` 为空    | 补 `["serial"]`                               |

其他情况不补隐式默认：

- `movable` 未开启时，不自动补 `enable: "node-move"` 或 `filter: ["serial"]`；
- 手动模式缺省 `enable` 视为不启用/不渲染；
- 手动模式缺省 `filter` 不做种类过滤，所有 Site 可选，业务需要限制时显式传数组或函数；
- `sites={false}` 等同于 `enable: false`，不生成、不渲染、不参与命中。

## 过滤语义

- `enable: "node-move"`：
  - 是否启用仅由节点移动状态决定（存在被移动节点时启用）；
  - 无论 `filter` 配置为 preset、数组还是函数，最终都会叠加 `filterSitesByNodeId(sites, movedNodeId, graph)`；
  - `filter: ["serial"]` 表示显示 serial 类且当前节点可移动到的合法落点。
- `enable: true`：
  - 始终按 `filter` 渲染，不自动叠加按被移动节点过滤；
  - 业务需要自行根据拖拽状态切换 `filter` / `renderSite` / `onSiteClick`。
- `enable: false`：不渲染、不命中。
- `filter` 回调不传 move/insert mode；上下文只提供只读图结构与 helper（如 `filterSitesByNodeId`）。
- 为保证展示与拖拽可落点一致，渲染集合与命中集合必须来自同一解析结果。

## 移除 size 与辅助线渲染

- 公开 API 不再有 `size` 配置。
- `getInsertionSites` 不再做线段可用长度判断和点位碰撞去重：点位按候选顺序依次返回并依次渲染，后来的点位覆盖前一个即可。
- 内部固定常量 `DEFAULT_SITE_SIZE = 24` 只用于内置 `+` 标记的视觉尺寸，不用于命中计算或点位生成。
- 辅助线由布局数据（`previewPath`）同步生成，与点位首帧一起渲染；点位层级高于辅助线，会覆盖辅助线端点，不需要测量 DOM、计算端点间隔或做两阶段渲染。
- 站点 DOM 尺寸只决定实际视觉与命中区域，不参与布局几何、辅助线路径或辅助线端点裁切。
- 风险：自定义渲染尺寸大于 24 时不会撑大点位布局间距，可能出现视觉重叠；点位数量不再按间距过滤。

## NodeGhost

- 最终尺寸只由 `nodeGhost.size` 决定，默认 24；非法值回退 24；不再读取 `sites` 尺寸，也不按节点短边截断。
- 初始轮廓仍按被拖动节点的实际尺寸渲染，用于“节点轮廓 → 配置尺寸圆形”的变形动画；初始尺寸来自节点测量尺寸，最终尺寸与节点尺寸无关。
- 拖拽会话不再为计算最终尺寸读取 sites 配置；节点宽高保留用于默认出现动画的起点轮廓。
- `NodeGhostRenderProps` 中的 `size` 为解析后的最终尺寸（默认 24），节点尺寸仅用于默认动画起点。

## 命中方式

- 目标点位依据实际渲染的 site DOM 确定，不做 `site.point` + 半径/距离等几何计算。
- 移动模式下 site 包装节点可命中（`pointer-events: auto`），自定义渲染内容在移动模式下不拦截事件（`pointer-events: none`）。
- 指针移动时优先从 `event.target.closest("[data-st-drop-target]")` 取 site key；触摸 pointer capture 或自动平移等没有合适事件 target 时，以顶层 `document.elementFromPoint` 的 DOM 命中结果兜底。
- 通过 site key 映射回当前渲染的 `Site`，用于 active 高亮和松手提交。
- 被 `filter` 过滤掉或 `enable` 关闭的点位不会渲染，因此不可能成为命中目标。
- 松手提交前确认目标 site key 在当前 DOM 中仍渲染，并从当前 `sites` 中取到对应 `Site`；目标已被过滤隐藏则不提交。
- 只使用顶层 DOM 命中结果，不穿透 Controls/弹窗等上层浮层去查找下方点位。
- 相关命中行为放到 browser 测试；`happy-dom` 无真实布局与 DOM 命中，DOM 测试通过事件目标验证，不 mock 几何替代。

## 后续实现清单

- `DragSitesLayer` → `SitesLayer`，移除业务手动挂载入口，仅保留 `Viewport` 唯一实例。
- 移除 `dropSites`、`resolvedDropSites` 及相关类型/命名，统一为 `sites` 配置与解析。
- `data.sites` 生成与 mode 过滤解耦：按当前配置/启用/过滤得到展示与命中一致的集合。
- `useNodeGhost` 移除半径命中与 sites 尺寸依赖，改为 DOM 命中与独立 ghost 最终尺寸；保留节点轮廓动画起点；提交前校验目标 site 仍渲染。
- 更新 DOM/browser 测试、playground、README、DESIGN；补齐 node-move 叠加过滤、DOM 命中、显隐切换、自动平移命中、辅助线同步等测试。
