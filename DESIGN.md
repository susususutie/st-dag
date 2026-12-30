# stDAG Canvas 设计约束

> 状态：已按本文完成 st-dag 重构；当前实现是专注 stDAG 的 `StDag` 正交画布。本文继续作为后续功能的设计约束。

## 0. 一句话定位

一个专注“单源单汇、可平面 stDAG”的 React 正交画布：输入 `nodes/edges`，严格校验数据，内置零交叉正交布局，固定正交连线，支持把节点插入到边上的图编辑。

### 0.1 关键决策

1. **专用而非通用**：只做 stDAG，避免通用布局与零交叉承诺冲突。
2. **planarity-first**：正交布局以平面嵌入为基础，不追求 Sugiyama rank。
3. **固定正交**：渲染器只画引擎路由，不做多套连线风格。
4. **编辑即图编辑**：拖动只用于插入/移动节点到边，不做自由摆放。
5. **验收即几何**：以最终渲染数据的独立几何校验为主判据，截图只做辅助。

---

## 1. 产品边界

### 1.1 目标

- 只服务 stDAG（st-planar DAG），不定位为通用 DAG 画布。
- 合法输入必须得到零交叉正交布局。
- 严格校验输入；非法数据明确拒绝，不静默降级。
- 固定正交连线；间距、对齐可配置。
- 保留 React 原生、节点即组件、SVG 连线、开箱即用的交互与 UI 套件。
- 支持通过实例方法把新节点插入边、移动链式节点到其他边；提交结果仍为完美布局。
- 节点移动内置为指针拖拽：独立预览渲染在视口层、跟随指针并随画布缩放，默认气泡在出现时从节点尺寸轮廓收成圆形（先保持轮廓再收拢，填充同步淡入），最终直径默认 24 且可由 `StDag.nodeGhost.size` 覆盖，与点位和节点尺寸无关；`StDag.sites` 统一配置点位并通过唯一内置 `SitesLayer` 渲染、经 `moveNodeToSite` 提交；移动不依赖 DataTransfer。

### 1.2 非目标

- 任意 DAG、非平面图、多源多汇图的展示与布局。
- “尽量少交叉”的启发式布局作为正式能力。
- 自由 2D 拖动、任意摆放。
- Sugiyama rank 对齐语义。
- 以截图或人眼作为验收主判据。
- 在布局失败时静默回退到允许交叉的布局。

### 1.3 通用与专用的分层

- **输入结构通用**：`nodes/edges/nodeTypes`。
- **渲染与交互壳**：`StDag` 容器、SVG 边层、viewport、节点容器、选择与平移缩放。
- **内置基础叠加组件**：Controls、ControlButton、Background、MiniMap、NodeToolbar、OverlayPortal、ViewportPortal。
- NodeToolbar 是节点锚定的成品工具栏；OverlayPortal / ViewportPortal 是屏幕坐标/图坐标的底层挂载点，内容自行定位，不承担节点工具栏职责。
- **布局与公共契约专用**：只接受 stDAG，只承诺正交零交叉。
- 如果未来需要通用 DAG，另做组件或包，不在本组件增加通用 fallback。

---

## 2. 术语与合法输入

- **DAG**：有向无环图。
- **source / sink**：唯一入度为 0、唯一出度为 0 的节点。
- **planar**：底层无向图可平面。planarity 是无向性质；有向性由 acyclic、单源单汇、st 检查承担。
- **st-planar**：DAG、单源 `s`、单汇 `t`、底层 `G` 可平面，且 `G + (s,t)` 可平面（`s`、`t` 共面）。补边方向为 `s→t`；planarity 检查作用于底层无向图。
- **bimodal**：某个嵌入中，每个节点的入边、出边分别连续。它是必要条件，不是充分条件。
- **合法输入（默认）**：简单图（无自环、无重复边）、单源单汇、st-planar。

双模态是嵌入属性，不作为用户 prop 暴露；由校验器内部计算并断言。

### 2.1 必须拒绝的反例

4-cycle 反例：

- 顶点 `a,b,c,d`；
- 边 `a→c, a→d, b→c, b→d`；
- 加 `s→a, s→b`、`c→t, d→t`。

它满足 DAG、单源单汇、可平面，并且在该平面嵌入中每个点的入/出边连续；但 `s`、`t` 不在同一面，`G + (s,t)` 不可平面，因此不是 st-planar，必须拒绝。

其他必测非法输入：

- 有环；
- 双源、双汇；
- 自环、重复边；
- K5、K3,3；
- 边端点缺失；
- 可平面但非 st-planar。

---

## 3. 领域不变量（MUST）

### 3.1 数据校验

- MUST 在初始数据、受控同步、每次图编辑后执行完整校验。
- MUST 拒绝不合法输入并返回结构化诊断；不得静默过滤或自动修复。
- 校验失败无法渲染时 MUST 在控制台通过 `console.error` 输出违规明细（同一非法图去重），避免静默失败。
- MUST 区分“非平面”和“可平面但非 st-planar（s/t 不同面）”。
- SHOULD 对非平面输入返回 witness（K5/K3,3 子图）或最小违规边集。
- 默认只接受简单图；若未来支持多重边，必须单独定义路由、校验和零交叉语义。
- 布局分解不得假定视觉零交叉等于逻辑边可平面：连续多路并行组生成 K3,3 过渡边，必须经过真实平面性校验后才能作为 golden fixture。

### 3.2 布局

- MUST 只对合法 stDAG 执行布局。
- MUST 输出 `positions + edgeRoutes + metrics/status`，不能只输出节点坐标。
- MUST 在最终渲染几何上测得零交叉；布局引擎自报的 `crossings` 不可作为验收依据。
- MUST 使用正交折线；不得把 bezier/smoothstep 作为正式连线。
- MUST 尊重节点尺寸、端口方向/位置、间距与对齐配置。
- MUST 确定性：同一输入与配置得到同一布局。
- MUST 在节点尺寸变化后重排，或明确标记布局失效。
- MUST NOT 在生产路径降级到启发式布局或允许交叉的布局。

### 3.3 渲染

- MUST 使用布局引擎给出的路由；渲染器不得自行发明路由。
- MUST 固定正交折线加圆角；描边宽度纳入净空计算，圆角折点净空单独检查或作为渲染契约验证。
- MUST 保留节点即组件、`nodeTypes`、SVG 连线、`edgeStates`、CSS 变量。
- MUST 把可见的共享/结构路径纳入几何校验；透明命中路径不纳入。
- SHOULD 复用现有 React/SVG 渲染壳，不重写视口与交互基础设施。

### 3.4 编辑

- MUST 把编辑定义为图编辑，不是自由布局拖动。
- MUST 支持：通过实例方法把新节点插入边；链式节点（入度=出度=1）移动到另一条边；单个或批量删除节点。
- MUST 提供内置节点移动（指针拖拽会话、独立预览、统一点位 `sites` + 唯一 `SitesLayer` 与 `moveNodeToSite` 提交）；节点移动 MUST NOT 依赖 HTML5 DataTransfer，预览 MUST 在图坐标视口层渲染并随画布缩放（默认由节点尺寸轮廓收成圆形（先保持轮廓再收拢，填充同步淡入），最终直径默认 24 并支持全局 `nodeGhost.size` 覆盖，与点位和节点尺寸无关，支持 `nodeGhost.render` / `nodeGhost` 自定义并在渲染函数中传递解析后的 `size`（`nodeGhost=false` 关闭））；保留布局快照（含 `edgeRoutes`）供完全自定义 UI。
- MUST NOT 在 v1 支持源节点、汇节点、分支节点的移动；必须明确拒绝。
- MUST 在编辑提交时执行：构造候选图 → 校验 → 布局 → 几何验收 → 提交/回滚。
- MUST 在编辑后重新校验；失败必须回滚到编辑前状态。
- MUST NOT 允许会产生自环、重复边、多源/多汇、非 st-planar 的编辑。
- 不要求拖动过程中保持完美；只要求提交结果完美。

---

## 4. 布局契约

### 4.1 技术路线

- 唯一布局：把 nodes/edges 分解为布局专用的串并联结构（串行链 + 一层并行组），复用旧版流程画布的主干/分叉/汇合几何计算。
- 不保留旧 flow 数据模型：没有 `FlowModel`、`compileFlow` 或 flow 输入；分解结构只存在于布局内部。
- 平面性检查使用内置纯 JS DMP 检查器；校验通过后再做串并联可布局性检查。复杂或不可布局的图如实返回 `certified=false`，不得伪装通过。
- 不使用 dagre/d3-dag/ELK/TopoLoom；没有第二套通用布局 fallback。

### 4.2 配置语义

- `direction`：主方向，同时控制端口方向；默认从左到右。
- `rankGap`：主轴连接段/相邻层间距，映射到旧版流程布局的 hGap。
- `nodeGap`：并行分支之间的间距，映射到旧版流程布局的 vGap。
- `crossAlign`：并行组在交叉轴（主干方向）上的对齐方式：start/center/end；默认 center。start 固定为交叉轴坐标最小侧（横向图上/纵向图左），end 为最大侧，不随 direction 翻转。center 让主干穿过中间分支（偶数条分支为中间两条之间），两条分支时与旧版视觉一致。
- `mainAlign`：并行分支在组内主轴跨度上的落位：source/center/target/space-between；默认 source，对应上游/下游侧；space-between 只拉伸多节点分支的内部间距，单节点分支保持在组起点。
- 如果引擎不原生支持这些参数，适配或后处理 MUST 在验收中证明参数生效。

### 4.3 布局结果

- 节点坐标、边路由、端口、bend 数、面积、crossings、overlaps、mode、warnings。
- 布局状态：`valid | stale | error`；编辑后标记 `stale`，直到重新布局。
- 交叉/重叠统计必须可以独立复算。

### 4.4 性能与 Worker

- 目标规模是工作流画布（几十到几百节点）；具体上限由 spike 决定。
- 大图 MUST 仍保证零交叉，或明确拒绝；不得用“大图降级”破坏承诺。
- Worker 可选；不得改变几何结果；必须有主线程回退与可用的打包方案。
- 布局接口异步、可取消；过期结果丢弃。

---

## 5. 渲染契约

- 节点：React 组件，通过 `nodeTypes` 注册；外层 `NodeWrapper`（`.st__node.st__node--<type>`）即节点盒，负责定位、尺寸、测量（ResizeObserver）、点击选中与整节点拖拽源（`moveSource="node"`）等交互状态暴露；不设置 `role="button"` 或 `tabIndex`，避免与节点内复杂控件冲突。点击节点表面选中节点，点击节点内交互控件、拖拽抓手或 `[data-st-no-select]` 区域不改变选中；整节点拖拽不从交互控件、`[data-st-no-drag]` 区域或嵌套 `draggable` 元素启动。整节点与抓手通过 pointer 事件启动内置移动会话（pointerdown 后超过阈值激活，不设置原生 draggable，不依赖 DataTransfer），Escape / pointercancel 取消；`NodeDragHandle` / `useNodeDragHandle` 将拖拽行为与展示渲染分离（可渲染圆点、箭头、图片等）；节点幽灵由画布在视口层统一渲染（`NodeGhost` / `useNodeGhost`），整节点与抓手均可通过 `nodeGhost` 自定义。基类 `.st__node` 不附加选中样式，状态样式仅做不改盒子尺寸的反馈（outline/box-shadow/border-color，不改 border-width），由节点类型自行实现。内置类型 `default`/`source`/`target` 视为内置自定义节点：默认盒子皮肤（含文字样式，最小尺寸 80×36）与 hover/selected 状态直接作用于 wrapper 的类型 class，不额外引入节点内容 class，类型名视为内置保留名（`junction` 为删除多入多出节点或隔离相邻并行组时补位的保留空白类型，不渲染内容）；节点 props 提供 `deletable`（外层 `deletable` 开启且当前节点允许删除时为 true）、`movable`（外层 `movable` 开启且策略允许时为 true）、`moveSource`（`"handle"` 时自定义节点渲染 `NodeDragHandle` 或用 `useNodeDragHandle` 自定义抓手元素，`"node"` 时由 wrapper 承载拖拽）、`structure`（是否并行、分支数等结构事实）、`deleteNode()`；内置节点据此在 hover/聚焦（删除按钮自身）/选中时显示删除按钮；业务删除规则通过外层 `deletable` 函数（`(node, structure) => boolean`）判定，库不内置业务拒绝逻辑；自定义节点只负责内容，wrapper 不提供默认皮肤，配置 `width`/`height` 时内容需铺满节点盒，未配置时由内容撑开，可通过 wrapper 状态（`data-selected`/`data-draggable`/`:hover`/`:active`/`:focus-within`）或 `selected` prop 实现状态样式。测量完成前隐藏。
- 边：每条逻辑边独立路由；正交折线；圆角；边样式由 CSS 变量与 `data-edge-id` 定制。
- 固定视觉：不在 bezier/smoothstep/正交之间切换；圆角与描边由 CSS 变量控制。
- 重叠策略：共线 overlap 单独统计；当前串并联数据的共享主干属于允许 overlap；crossing 必须为零。
- 边叠压：SVG 无 z-index，绘制顺序 = `edges` 数组顺序；结构段固定最底层，悬停边临时置顶。
- 结构路径与命中路径：可见结构段纳入校验；透明命中路径排除。
- 拖拽目标与节点幽灵：统一点位经唯一内置 `SitesLayer` 直接在 `.st__viewport` 渲染；`StDag.sites` 统一接收 `enable` / `filter` / `renderSite` / `site` / `line` / `onSiteClick`，其中 `site` 由 `SitesLayer` 转换为层 CSS 变量、`line` 转换为路径 CSS 变量作为唯一样式生效入口；节点移动使用 `enable: "node-move"` 预设，在指针拖拽激活时按被移动节点过滤显示目标、按实际渲染 DOM 命中高亮并经 `moveNodeToSite` 提交；节点幽灵由 `NodeGhost` 在视口层按图坐标渲染、随画布缩放并跟随指针；默认单元素 `.st__node-ghost`，自定义 `render` 直接输出自有 DOM 与定位。
- 叠加层：Controls、Background、MiniMap、NodeToolbar、OverlayPortal、ViewportPortal 由本包提供；NodeToolbar 按目标节点自动定位，两个 Portal 只提供图层挂载、内容自行定位；它们读取视口/布局快照，不参与布局几何。

### 5.1 附加组件样式契约

- 独立组件的大部分静态视觉样式依赖 `.st-dag` 上的全局 CSS 变量（如边框、圆角、阴影、节点色等默认 token）。
- 允许通过组件 props 配置的少量样式，由 props 驱动：props 未传时使用组件内默认值，渲染时把解析后的值写到组件根节点的 CSS 变量上，组件样式规则消费该变量；变量作用域限定在对应组件根节点及其子树。
- `style.css` 的 `.st-dag` 不定义可由组件 props 覆盖的变量（如 `--st-minimap-viewport-stroke` / `--st-minimap-viewport-fill`），其余组件静态 token 继续保留在 `.st-dag` 全局。

### 5.2 MiniMap 内容与视口框

- **内容区**：以认证布局的节点包围盒为内容范围，等比缩放后在小地图内完整展示并双向居中；`padding`（默认 8px）为内容区到小地图边框的统一留白，内容不越出带留白的内区。
- **缩放**：先按内区对内容包围盒求 `fitScale`；可选 `maxScale`（图坐标到缩略图像素的最大比例，不传不限制，非正数或非法值忽略）提供上限：`scale = min(fitScale, maxScale)`。内容较小时可通过 `maxScale` 限制放大，节点只占中间一块、四周留白充足；内容较大时由 `fitScale` 决定并铺满内区。aidrx 传 `maxScale={0.08}` 以复现旧版小地图的留白效果。
- **视口框**：按当前视口与小地图比例换算为内容区坐标下的矩形。
- **裁剪**：视口框始终按比例完整渲染，不在内容区边界处隐藏或截断；内容区（`.st__minimap-scene`）不裁剪溢出，越界部分统一由整个小地图外框（`.st__minimap` 的 `overflow: hidden`）裁剪；`autoShow` 只负责整块小地图的显隐，与此规则独立。
- **样式 props**：
  - `viewportBorderColor?: string`，默认 `#2563eb`；
  - `viewportBackgroundColor?: string`，默认 `rgb(37 99 235 / 12%)`。
- **CSS 变量**：`MiniMap` 根节点只生成上述两个由 props 驱动的 `--st-minimap-viewport-*`；未传 props 时用默认值，传入时以 props 覆盖。其余 `--st-minimap-*` 静态 token 继续定义在 `.st-dag` 全局，`.st__minimap*` 规则统一消费这些变量；`.st-dag` 中不再保留 `--st-minimap-viewport-*` 定义。
- **缺陷背景**：旧实现视口框随缩小放大后被内容区 `overflow: hidden` 提前截断，同时半透明填充盖住全部节点；按本条改为内容区不裁剪、由整个小地图统一裁剪。
- **验收**：
  - DOM 测试覆盖默认/覆盖的视口框 CSS 变量、视口框越界时仍保留并按比例渲染（包括缩小与平移越界）、内容居中与 `padding` 留白、`maxScale` 限制放大倍率与非法值忽略、不传时仍按 `fitScale` 铺满内区；
  - browser 测试覆盖真实布局下缩小/平移画布后视口框仍存在并超出小地图外框、内容区 `overflow: visible`、小地图 `overflow: hidden` 且小地图内容仍居中完整；
  - 检查 `style.css` 的 `.st-dag` 不再定义 `--st-minimap-viewport-*`，其余静态 `--st-minimap-*` 保留。

---

## 6. 编辑契约

### 6.1 插入节点

- 把节点插入边 `u→v`：拆为 `u→new→v`，通过 `insertNodeOnEdge` 提交事务。
- 在节点扇出点后插入：拆开全部出边，`node→new→原后继`，通过 `insertNodeAfterNode` 提交事务。
- 在节点扇入点前插入：拆开全部入边，`原前驱→new→node`，通过 `insertNodeBeforeNode` 提交事务。
- 新节点生成唯一 id，携带 type/data；提交前必须已有可解析尺寸（配置或测量）。
- 排除会产生自环、重复边或非法图的目标；受控模式下的编辑也必须通过这些事务方法进入画布。

### 6.1.1 插入目标定位

- `getInsertionSites(snapshot, options?)` 基于认证布局快照计算可用插入位置，不涉及 DOM 拖拽或目标渲染；`options` 支持 `size`（默认 24）与 `branchSlots`（是否生成并行分支新增槽位，默认 false）。
- 边目标取该逻辑边独占子段（不与其他逻辑边共线重叠）的中点；无独占子段时不返回。
- 扇出/扇入端口取该节点所有出道/入道公共干线的中点；无公共干线时不返回；结果携带受影响 `edgeIds`。
- 可用线段短于标记直径（`size`）或目标中心间距小于 `size` 时不返回；冲突按稳定顺序先到先得。
- `getMoveSites(snapshot, nodeId, options?)` 与插入目标同构，额外排除被移动节点自身端口、相邻边的无效映射，并过滤会产生相同图或编辑预检失败的目标；相邻边无节点端口时映射为“插到邻居前/后”。
- 落点映射集中为 `StDagHandle.moveNodeToSite` / `insertNodeAtSite`（`useStDag()` 同）；`StDag.sites` 统一归一化并解析点位启用、过滤、自定义渲染、样式、点击回调与关停；唯一 `SitesLayer` 直接在 `.st__viewport` 图坐标层渲染，位于点位层之后的 `NodeGhost` 以 DOM 顺序压在点位之上。
- 仅保证内置 `stDagLayoutEngine` 输出；自定义布局引擎的定位配套留待后续设计。

### 6.2 链式节点移动

- 画布提供节点移动的指针拖拽源与内置目标渲染：默认 `moveSource="node"` 由 `NodeWrapper` 整节点拖拽，`moveSource="handle"` 由 `NodeDragHandle` / `useNodeDragHandle` 拖拽；指针移动超过阈值后渲染独立预览（视口层、随画布缩放、默认由节点轮廓收成圆形（先保持轮廓再收拢并淡入填充，无高光/阴影），最终直径默认 24 且全局可用 `StDag.nodeGhost.size` 覆盖，与点位和节点尺寸无关，`StDag.nodeGhost.render` 或 `NodeDragHandle.nodeGhost` 可自定义并接收解析后的 `size`），不写入 DataTransfer；点位由唯一 `SitesLayer` 渲染，指针经实际渲染 DOM 命中高亮并通过 `moveNodeToSite` 提交，提交前确认目标 site 仍渲染存在；`StDag.sites` 可关停或定制启用/过滤/渲染/样式/点击，`StDag.onMove` 回调提交结果与落点。拖动期间支持边缘自动平移视口：开启/关闭仅由 `autoPanOnNodeMove` 控制（默认开启），边带 32px、速度随压入深度线性增长，最大速度由 `autoPanSpeed` 控制（屏幕像素/秒，默认 900，非法值回退默认，按 rAF 时间间隔推进并按对角合成限幅），指针离开边带、松手、取消或窗口失焦即停止；平移范围限制在当前内容包围盒（节点矩形与边路由点）外扩 64px 屏幕余量内（不复用 fitView padding），每个方向到达对应边界时只停止该方向，无位移时停止循环，已在边界外时不强制拉回；每帧用新视口重算指针图坐标与 DOM 命中，预览保持跟随指针，视口变化不进入几何历史。

- 仅允许入度=出度=1 的节点。
- 先从原位置摘除并修复 predecessor→successor，再插入目标边。
- 源节点、汇节点、分支节点拒绝；目标边过滤自环和重复边。
- 这些操作在理论上保持 DAG、单源单汇、平面性，但仍 MUST 重新校验。

### 6.3 节点删除

- `deleteNodes(nodeIds)` 按剩余图的整体结果重连：链式节点折叠 pred→succ，单侧多分支直接重连；并行分支内删除折叠分支链，整条分支被删空时移除分支，并行组只剩一条分支时合并为串行；多入多出节点删除后若导致相邻并行组直接相连，则替换为不可交互的空白 `junction` 节点（1×1）维持可布局结构。
- `source/target` 结构节点与不可交互节点由画布内置禁止删除；其余中间节点在 `deletable` 开启后按默认规则或业务函数判定。删空全部节点、产生自环或重复边时失败；候选图校验或布局认证失败时整体回滚。
- 是否允许删除由业务判读：`deletable` 为 `true` 时放行可交互中间节点；传入函数时由函数 `(node, structure) => boolean` 同时约束内置删除按钮与 `deleteNodes` 实例方法。库提供 `structure`（是否并行、分支数、分支序号/大小、是否源/目标、是否可交互等）事实，不内置业务策略；`getNodeStructure(graph, id)` 提供同源查询。
- 通过统一编辑事务提交；删除选中节点时清空选择。
- 外层 `deletable` 为 opt-in 的删除交互开关（boolean 或函数），经节点 props 下发为解析后的 boolean；自定义节点自行实现删除 DOM。
- 业务级联删除/取消通过 `onBeforeDelete({ nodeIds, graph, nodeStructures })` 在删除前返回最终节点 id 数组（空数组取消删除），内置删除按钮 / 节点 `deleteNode()` / `deleteNodes()` 全部走同一入口；返回集合一次性进入 `deleteNodes` 事务，统一做结构重连、junction 清理/补位、合法性校验与布局认证，失败整批回滚。`onDelete({ nodes, edges })` 仅在删除成功且实际删除节点后触发，携带被删除节点快照与实际移除的边，仅作业务通知。受控模式通过 `useStDagState` 维护通用 `nodes/edges`（导出 `nodes/edges/setGraph/updateNode/removeNodes`），`setGraph` 直接作为 `onGraphChange` 接收完整图快照，并在内部校验图合法性、禁止删除/替换已有 source/target 结构节点；非受控模式直接提交内部图。回调抛错/返回非法值/异步期间图变化以 `delete-before-failed` / `graph-changed` 失败。

### 6.4 事务模型

- dragStart：记录当前图快照。
- dragMove：只做命中、高亮、ghost 预览，不修改最终坐标。
- drop：候选图校验、布局、几何验收、提交或回滚。
- 不要求拖动过程实时布局；不得在拖动中直接改最终节点坐标。
- 撤销/重做覆盖图编辑；视口变化不进入几何历史。

---

## 7. 测试方案与验收契约

### 7.1 方案选择

| 方案             | 角色       | 是否主判据 | 说明                                                              |
| ---------------- | ---------- | ---------- | ----------------------------------------------------------------- |
| 最终渲染几何校验 | 正确性验收 | 是         | 从 DOM/SVG 提取真实节点框与路径，独立计算交叉、穿节点、间距、端口 |
| 语义黄金快照     | 回归       | 辅助       | positions/routes 四舍五入后的 JSON；diff 可读，不依赖像素         |
| 属性/变形测试    | 覆盖扩展   | 补充       | 随机合法 stDAG、插入/移动、gap/方向变换                           |
| DOM/E2E 交互     | 交互验收   | 是         | 内置节点拖拽、链式移动、fitView、实际 SVG                         |
| 像素截图         | 回归报警   | 否         | 字体、抗锯齿、浏览器版本不稳定；只做辅助                          |
| 人工目检         | 无         | 否         | 不进入 CI，不作为验收依据                                         |

选择原则：

- 能用几何判定的，不用像素；
- 能用最终渲染数据的，不用布局引擎自报数据；
- 能用结构化 violations 的，不用 boolean；
- 能用负向控制证明校验器有效的，不假设它有效；
- 截图只在几何无法覆盖的样式回归中使用，且不阻塞主流程。

选择理由：

- 布局正确性最终体现为“用户看到的线有没有交叉/穿节点”，所以以最终渲染数据为准；
- 几何不变量确定、可解释、可自动判定，不依赖字体/抗锯齿/浏览器版本；
- 引擎的 `crossings` 是自报值，只能作为一致性检查，不能作为验收；
- 截图基线更新仍需人判断，不能作为“零交叉”的证明。

### 7.2 验收链路

```text
nodes/edges
  -> 领域校验（st-planar）
  -> 布局（positions + edgeRoutes + metrics）
  -> 渲染
  -> 从最终 DOM/SVG 提取几何
  -> 坐标归一化
  -> 几何校验器
  -> PASS / violations
```

| Gate           | 内容                                        | 失败处理                     |
| -------------- | ------------------------------------------- | ---------------------------- |
| A 领域校验     | acyclic、单源单汇、简单图、`G+(s,t)` 可平面 | 拒绝输入，返回结构化诊断     |
| B 布局契约     | routes 完整、正交、端口正确、配置生效       | 视为引擎错误，不渲染正式结果 |
| C 最终几何     | 零交叉、无穿节点、净空、方向、无自交        | 测试失败；编辑场景回滚       |
| D 编辑事务     | 候选图合法、重排成功、提交/回滚正确         | 回滚，保持原图               |
| E 确定性与性能 | 同输入同结果；性能在目标内                  | 测试失败或告警               |
| F 截图回归     | 样式/颜色/圆角视觉回归                      | 只告警，不阻塞正确性         |

### 7.3 主判据：独立几何校验器

- MUST 独立于布局引擎；从最终节点矩形与最终路由重算。
- MUST 返回结构化 violations（edge/node id、坐标、类型），不能只返回 boolean。
- MUST 在单元测试和 E2E 共用同一判定逻辑。
- MUST 有负向控制：人为制造交叉、斜线、穿节点、间距不足、端口错误，校验器必须失败。
- MUST 有自己的单元测试与属性测试；不得是“永远通过”的实现。
- MUST 区分 proper crossing、共线 overlap、共享端点、T 型接触、边穿节点。
- MUST 输出可用于定位的 metrics：crossings、overlaps、bends、minGap、违规坐标。

验收判定：

- PASS：所有 MUST gate 通过；`violations.length === 0`；crossings 为 0；无穿节点；端口/间距/方向正确。
- WARN：风格指标偏离、overlap 策略命中、性能低于目标、截图差异；不改变正确性结论。
- FAIL：任一 MUST 不变量失败；非法输入未被拒绝；引擎 stats 与独立复算不一致；布局不确定。

### 7.4 底层逻辑

1. **坐标归一化**
   - 统一到画布内容坐标；反解 viewport 的 translate/zoom。
   - 主几何测试使用 zoom=1、pan=0；另加 zoom/pan 不改变内容几何的测试。
   - 节点用 border-box；`getBoundingClientRect` 除以 zoom 或用 `offsetWidth/height`。
   - 边 `d` 使用 SVG user units；若存在 viewBox/transform，用 CTM 映射。
2. **节点轮廓**
   - 使用节点框架的 border-box；不包含 shadow、toolbar、选中光晕。
   - 圆角/描边占用单独定义，纳入净空。
   - 叠加层若可能压边，作为独立 overlay 测试，不混入布局几何。
3. **路径提取**
   - 主判据使用实际渲染的 `d`，不是只读布局 routes。
   - 解析已知命令（当前为 `M/L/Q`）；`Q/A` 按容差展开或精确求交。
   - 同时比对实际 `d` 与引擎 routes；不一致视为渲染契约失败。
   - 可见结构/共享路径纳入；透明命中路径排除。
4. **几何判定**
   - 矩形-矩形：区间重叠；间距用轴对齐距离。
   - 线段-矩形：水平段看 y 区间与 x 区间；垂直段同理；区分端点落边界与进入内部。
   - 线段-线段：H-V 求交；H-H/V-V 判共线重叠；共享端点、T 型接触单独分类。
   - 自交：同一路由段两两检查。
   - 净空：边-边为 `strokeWidth + edgeGap`；边-节点为 `strokeWidth/2 + 圆角半径 + nodeEdgeGap`；圆角折点由折点检查或渲染契约覆盖。
   - 所有判定使用 epsilon；先做 bbox 剪枝再精确计算。
5. **容差与保守性**
   - 校验器应比视觉更严格或等价，不能更松。
   - 展开容差必须小于最小净空；否则视为不可靠。
   - 圆角要么精确展开，要么要求中心线净空不小于半径。
6. **报告**
   - 每个违规包含类型、edge id、node id、坐标、相关配置。
   - 失败信息可直接复现到 fixture，不依赖截图说明。

### 7.5 校验器自身的可信度

- 表驱动单元测试：交叉、共线重叠、共享端点、T 型、端点落边界、矩形角、epsilon 临界。
- 属性测试：对称性、平移不变性、矩形/线段判定一致性。
- 负向控制：合法布局人为制造交叉/斜线/穿节点/间距不足/端口错误，必须失败并报出正确 id。
- 变异测试：故意改坏布局或渲染，测试必须变红。
- 没有负向控制的校验器不算验收工具。

### 7.6 测试分层与 CI

| 层               | 工具            | 内容                                   | 阻塞         |
| ---------------- | --------------- | -------------------------------------- | ------------ |
| 纯几何/属性/黄金 | Vitest（Vite+） | 判定函数、随机合法图、语义快照、确定性 | 是           |
| E2E DOM/SVG/交互 | Playwright      | 实际渲染几何、拖入/移动、fitView、回滚 | 是           |
| 截图             | Playwright      | 少量 canonical 样式回归                | 否，单独 job |
| 性能             | benchmark       | 布局/校验耗时、Worker 路径             | 视目标       |

- CI 必须串行执行测试与 E2E，避免并发启动多个 dev server。
- E2E 固定浏览器、viewport、DPR、字体，禁用动画，等待布局完成。
- `vp check` 负责格式、lint、类型；测试不能替代类型检查。
- 截图失败不改变正确性结论；需要人工确认基线时，不与几何 gate 混在一起。

### 7.7 Fixtures

- 合法：当前串并联数据全量变体、通用 stDAG 交叉边、长跨层边、fan-in/out、单节点/两节点、密集平面图。
- 非法：有环、多源、多汇、K5、K3,3、4-cycle 反例、自环、重复边、缺失端点。
- 编辑：插入到每类边、链式节点前后移动/跨分支移动、源/汇/分支移动拒绝、回滚。
- 变形：`rankGap/nodeGap` 加倍后间距单调；方向转置后几何转置；输入顺序打乱后确定性或同构。
- 当前串并联数据是 golden fixture，必须零交叉。

### 7.8 视觉风格与截图的定位

- 目标风格是“正交 + 间距可控”，当前串并联数据作为零交叉和回归参考。
- 可测试风格指标：正交、零交叉、间距、方向单调、bend 数、面积、宽高比、对齐模式。
- 无法量化的“好看”不是验收项；要么定义指标，要么明确为非目标。
- 截图只做辅助回归，不作为验收主判据；若使用，必须固定浏览器、viewport、DPR、字体并禁用动画。

---

## 8. 架构与 API 约束

- 公共 API 以 `nodes/edges/nodeTypes/edgeStates/direction/rankGap/nodeGap/crossAlign/mainAlign/minZoom/maxZoom/fitView/layoutEngine/planarity/onInvalid/onLayoutStatus/onGraphChange` 为核心；`getLayoutSnapshot()` 提供 graph/positions/dimensions/edgeRoutes。
- 拖拽组件：`SitesLayer`（唯一内置点位层，直接渲染在 `.st__viewport` 图坐标层）、`NodeGhost`、`useNodeGhost`、`NodeDragHandle`、`useNodeDragHandle`、`StDag.sites` / `nodeGhost` / `autoPanOnNodeMove` / `autoPanSpeed` / `onMove`。
- 图状态由 `StDagProvider` 的四层状态统一管理（单个 reducer 状态树 + `Dispatch` / `Config` / `Data` / `Reactive` 四层 Context，参考 react-node-flow 的 `StoreProvider`）；`StoreUpdater` 只负责 props → store 同步，与 Provider 初始化共用同一套默认值解析；edges 是一等数据；编辑失败保持原图。
- 状态按更新频率分层：`Config` 保存静态 `uid/domNode`；`Data` 保存解析后的 props 配置、图/布局/尺寸/点位/选中与实例能力；`Reactive` 保存 `viewport`、平移/拖拽幽灵/hover 等高频交互状态；组件通过 `useData/useReactive/useConfig/useDispatch` 直接消费，不逐层透传 props。
- 组件分层：`StDag` 仅负责根节点与图层骨架；`Wrapper` 按需包裹 `StDagProvider`；`StoreUpdater` 无 DOM；图与布局状态在 `useStDagCanvas`、视口能力在 `useStDagViewport`、编辑事务与 handle 在 `useStDagEditing`、拖拽幽灵在 `useNodeGhost`；容器链路按 xyflow 分为 `ZoomLayer`（缩放事件与根 DOM 注册）→ `PanLayer`（空白拖拽平移与清选中）→ `Viewport`（应用 Reactive 层 transform）→ `EdgeRenderer` / `NodeRenderer` / 点位 / 幽灵，`OverlayPortal` 占位在画布外层。
- 实例方法包括：`fitView`、`zoomIn`、`zoomOut`、`getViewport`、`getGraph`、`getNodes`、`getNode`、`getEdges`、`getEdge`、`selectNode`、`clearSelection`、`getLayoutStatus`、`getLayoutSnapshot`、`insertNodeOnEdge`、`insertNodeAfterNode`、`insertNodeBeforeNode`、`moveNodeToEdge`。
- 落点定位导出 `getInsertionSites(snapshot, { branchSlots? })` 与 `getMoveSites(snapshot, nodeId, options?)`，返回边目标、节点端口与分支槽位（含受影响 `edgeIds`），不做线段长度阈值或碰撞去重，不返回无法定位或无效移动目标；落点映射 `dag.moveNodeToSite` / `dag.insertNodeAtSite` 集中在 `utils/drop-actions.ts`；统一点位由 `StDag.sites` + `SitesLayer` 渲染。
- Provider/hooks：`StDagProvider`、`useStDag`、`useNodes`、`useNode`、`useEdges`、`useEdge`、`useViewport`、`useSelection`、`useNodesInitialized`、`useLayoutStatus`、`useNodeDragHandle`；一个 Provider 对应一个画布实例。
- 不保留旧 flow 数据模型；输入始终是 nodes/edges，内部只构建布局专用的串并联分解。
- 布局引擎接口：`LayoutInput → LayoutResult`；允许同步或异步。
- 运行时零额外依赖，仅 peer `react` / `react-dom`。
- 包名与组件名体现 stDAG：包为 `st-dag`，主组件为 `StDag`；不保留通用 DAG 入口。
- 破坏性变更可接受于 0.x；需要在文档中写明迁移路径。

---

## 9. 明确不做

- 任意 DAG、非平面图、多源多汇图的布局。
- 启发式“尽量减少交叉”作为正式能力。
- 自由 2D 拖动、任意摆放、Sugiyama rank 对齐。
- 用截图或人眼作为验收主判据。
- 信任布局引擎自报的 crossings。
- 在布局失败时静默降级为交叉布局。

---

## 10. 待决策

- 内置分层正交布局在复杂 stDAG 上的认证覆盖率与性能上限。
- `direction` 的取值联合（当前为 `LR` / `RL` / `TB` / `BT`）。
- Worker 默认开关与打包方式。
- 共享边 overlap 的正式策略。

---

## 11. 变更规则

- 任何新功能必须说明它保持或改变了哪些不变量。
- 放宽任何 MUST 视为产品决策，需要明确记录。
- 测试必须覆盖：合法输入、非法输入、编辑事务、负向控制、确定性。
- 本文与 README 冲突时，以本文作为后续方向；迁移完成后同步更新 README。

## 12. 功能准入清单

新增或修改功能前逐项确认：

- [ ] 输入仍限定在合法 stDAG；非法数据有结构化诊断。
- [ ] 布局仍输出 positions + edgeRoutes + metrics，且 crossings 可独立复算。
- [ ] 渲染仍只使用引擎路由，固定正交；圆角与描边纳入净空。
- [ ] 编辑仍是图编辑事务，有校验、提交/回滚；未引入自由拖动。
- [ ] 几何校验器覆盖新场景，并有负向控制。
- [ ] 当前串并联 golden fixture 仍为零交叉。
- [ ] 未违反第 9 节“明确不做”。

## 13. 实施进度

已完成：

- 领域类型、结构校验、st-planar 编排与 `validateStDag`。
- 纯 JS DMP 平面性检查器，默认接入 `validateStDag`。
- 独立正交几何校验器 `validateOrthogonalLayout`。
- nodes/edges → 布局专用串并联分解。
- 初始分层正交布局引擎 `stDagLayoutEngine`，输出 positions/routes/ports，并自认证。
- `StDag` 骨架：nodes/edges 渲染、校验、默认/注入布局引擎、pan/zoom/fitView、编辑事务。
- 插入节点：拆边/扇出后/扇入前事务、校验/布局/回滚；链式节点移动 API；布局快照公开 `edgeRoutes`，`getInsertionSites` / `getMoveSites` 提供目标定位；`moveNodeToSite` / `insertNodeAtSite` 集中落点映射；统一 `StDag.sites` + `SitesLayer` 渲染目标。
- 节点拖拽：内置指针拖拽会话与独立预览（视口层随画布缩放、默认轮廓动画收圆、支持自定义 nodeGhost）；`NodeDragHandle` / `useNodeDragHandle` 功能与渲染分离、`moveSource` 抓手/整节点模式、节点内交互与选中/拖拽冲突协调；移动不使用 DataTransfer；拖动边缘自动平移（`autoPanOnNodeMove` / `autoPanSpeed`，rAF 按时间推进，按内容包围盒外扩 64px 余量按轴限位，平移后重算节点幽灵与落点命中）。
- 最终 DOM/SVG 几何提取 `extractCanvasGeometry` 与 `M/L/Q` 解析；jsdom 集成测试把实际渲染路径送入独立几何校验器。
- 当前串并联 golden fixture 通过默认校验与内置布局认证；三路连续并行组生成 K3,3 的输入被拒绝。
- 主干布局已复现旧版流程画布的中央主干/分叉汇合视觉；编辑后重新构建串并联分解，支持 LR/RL/TB/BT，不存在通用分层回退。
- 全项目重构完成：旧 DagFlow/store/hooks/additional-components 已删除，新实现按 types/utils/container/components/hooks/styles 分层；包名统一为 `st-dag`，主组件 `StDag`。
- 内置 Controls、ControlButton、Background、MiniMap、NodeToolbar、OverlayPortal、ViewportPortal；`StDagProvider` 以四层 Context（Dispatch/Config/Data/Reactive）统一承载全局状态，`useStDagContext` 作为兼容组合入口，内部组件直接消费 `useData/useReactive/useConfig`。
- playground 覆盖基础布局、可布局的串并联、方向、间距对齐、自定义节点、画布内拖拽移动（内置落点与自定义预览/落点）、非法图诊断、画布层与附加组件。
- 当前全量 48 个测试文件、345 个测试通过。

待完成：

- Playwright/真实浏览器 E2E 纳入 CI（当前仅 smoke + jsdom）。
- 圆角折点净空的严格校验（当前边-边按描边宽度，折点使用 shortcut 注释）。
- Worker 适配与打包验证。
- 更复杂 stDAG 的布局认证覆盖率、性能与端口表消费。
