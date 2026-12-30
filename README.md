# st-dag

`st-dag` 是一个 React 正交画布，只接受单源单汇、可平面、可分解为串行链与一层并行组的串并联 stDAG。节点与边是唯一数据源；画布默认执行 st-planar 校验和分层正交布局，并只渲染通过几何认证的结果。

- 内置平面性检查与 `G + (s, t)` 可平面校验
- 分层正交布局，输出节点坐标、边路由、端口与几何指标
- 固定正交连线、圆角、平移缩放、fitView、节点选择
- 内置节点移动（指针拖拽、随画布缩放的独立预览、默认轮廓收圆动画、可自定义 nodeGhost）与统一内置点位层（`sites` + `SitesLayer`）
- 内置串并联布局分解，渲染效果与旧版流程画布的中央主干/分叉汇合一致

## 安装

```bash
pnpm add st-dag
```

```tsx
import { StDag } from "st-dag";
import "st-dag/style.css";
```

## 快速开始

```tsx
import { StDag } from "st-dag";
import "st-dag/style.css";

const nodes = [
  { id: "start", data: { label: "开始" } },
  { id: "a", data: { label: "处理 A" } },
  { id: "b", data: { label: "处理 B" } },
  { id: "end", data: { label: "结束" } },
];

const edges = [
  { source: "start", target: "a" },
  { source: "start", target: "b" },
  { source: "a", target: "end" },
  { source: "b", target: "end" },
];

export default function App() {
  return <StDag fitView defaultNodes={nodes} defaultEdges={edges} />;
}
```

## 数据模型

```ts
interface Node<T = Record<string, unknown>> {
  id: string;
  type?: string;
  data?: T;
  /** 可选；未配置时由渲染层测量 */
  width?: number;
  height?: number;
}

interface Edge<T = Record<string, unknown>> {
  /** 默认值为 `${source}->${target}` */
  id?: string;
  source: string;
  target: string;
  data?: T;
}
```

`StDag` 会在以下阶段拒绝非法输入，并返回结构化诊断：

1. 节点/边 id、端点、自环、重复边等结构约束；
2. 有向无环；
3. 恰好一个源节点和一个汇节点；
4. 底层无向图可平面；
5. 补上 `source -> sink` 后仍可平面（st-planar）；
6. 可分解为串行链与一层并行组（无嵌套并行组/空并行路径）。

非法图不会进入布局，画布显示错误卡片并通过 `console.error` 输出违规明细；可通过 `onInvalid` 获取完整 `Validation`。

```tsx
<StDag
  defaultNodes={nodes}
  defaultEdges={edges}
  onInvalid={(validation) => {
    console.log(
      validation.planar,
      validation.stPlanar,
      validation.layoutCompatible,
      validation.violations,
    );
  }}
  onLayoutStatus={(status) => {
    // status.certified / status.reason / status.validation?.metrics
  }}
/>
```

## 唯一布局

内置布局引擎是项目唯一布局：它先把 `nodes/edges` 分解为布局专用的串并联结构，再计算中央主干、分叉与汇合路由。布局结果必须通过最终几何验收才会渲染。

| prop           | 默认值     | 说明                                                                       |
| -------------- | ---------- | -------------------------------------------------------------------------- |
| `direction`    | `"LR"`     | `LR` / `RL` / `TB` / `BT`                                                  |
| `rankGap`      | `160`      | 主轴连接段/相邻层间距                                                      |
| `nodeGap`      | `16`       | 并行分支间距                                                               |
| `crossAlign`   | `"center"` | 交叉轴（主干）对齐：`start` / `center` / `end`                             |
| `mainAlign`    | `"source"` | 主轴（并行分支落位）对齐：`source` / `center` / `target` / `space-between` |
| `minZoom`      | `0.5`      | 最小缩放                                                                   |
| `maxZoom`      | `2`        | 最大缩放                                                                   |
| `fitView`      | `false`    | 首次布局后自动适配；对象形式同时作为 `fitView()` 的默认参数                |
| `layoutEngine` | 内置       | 同步或异步布局引擎                                                         |
| `planarity`    | 内置       | 可注入的 `PlanarityChecker`                                                |

`crossAlign` / `mainAlign` 对应 flexbox 的 `align-items` / `justify-content`：`crossAlign` 以主干为基准，`start` 让首条分支端口落在主干上、`end` 贴末条分支，`center` 让主干穿过中间分支（偶数条分支时为中间两条之间）；`mainAlign` 在组内主轴跨度内移动整条分支，`source` / `center` / `target` 分别对齐分支头、居中、对齐分支尾，`space-between` 则拉大多节点分支的内部间距，使各分支首尾同时对齐。`space-between` 下单节点分支保持在组起点，`rankGap` 成为最小间距。两者只影响位置，不改变节点尺寸。

`fitView` 支持对象形式配置 `Padding` 与拟合缩放范围 `minZoom` / `maxZoom`。`Padding` 四向均使用流向语义：`source` / `target` 对应主轴上游/下游，`start` / `end` 对应交叉轴起始/末尾侧（横向图为上/下，纵向图为左/右）。未提供的方向默认 32，显式写 `0` 才清零；`padding` 也可直接传数字，表示四向使用同一值。

拟合缩放范围只作用于 `fitView` 计算结果（首次自动 fit 与手动 `fitView()`），与全局 `minZoom` / `maxZoom` 取交集、只能收紧，不影响滚轮和缩放按钮。`StDagProps.fitView` 的对象会作为 `fitView()` 的默认参数，实例方法显式传入的字段按字段覆盖。

注意 fit 是“约束范围内的最佳拟合”，不保证一定全览：

- `maxZoom` 是安全的：低于自然拟合缩放时只会把内容缩得更小，仍完整可见，只是周围留白变大。
- `minZoom` **不安全**：高于自然拟合缩放时会被迫放大到内容溢出画布，无法保证全览，超出部分只能平移查看。溢出时主轴优先对齐 `source` 侧（LR 左、RL 右、TB 上、BT 下），交叉轴保持居中；`fitView`、自动 fit 与 Controls 1:1 共用该策略。需要点击适配后一定全览时，不要调高 `fitView.minZoom`，并确保全局 `minZoom` 足够小。

```tsx
<StDag fitView={{ padding: { source: 64, start: 24 }, minZoom: 0.6, maxZoom: 1 }} ... />
ref.current?.fitView({ padding: { target: 16 } });
ref.current?.fitView({ padding: 10, maxZoom: 1.2 });
```

布局认证失败时不会降级为交叉布局：`onLayoutStatus` 会收到 `certified: false` 与原因，画布显示“布局未通过认证”。

## 画布与实例方法

画布支持滚轮缩放、拖拽平移、节点点击选择与 `fitView`。节点位置完全由布局引擎决定，不提供自由拖动。

```tsx
const ref = useRef<StDagHandle>(null);

<StDag ref={ref} defaultNodes={nodes} defaultEdges={edges} fitView />;

ref.current?.fitView({ padding: { source: 48, target: 48 } });
ref.current?.getViewport();
ref.current?.getGraph();
ref.current?.getLayoutStatus();
```

| 方法                                       | 说明                                                 |
| ------------------------------------------ | ---------------------------------------------------- |
| `fitView(options?)`                        | 适配当前认证布局；`options` 为 `FitViewOptions`      |
| `zoomIn()` / `zoomOut()`                   | 围绕画布中心缩放                                     |
| `getViewport()`                            | 读取 `{ x, y, zoom }`                                |
| `getGraph()`                               | 读取当前节点与边                                     |
| `getLayoutStatus()`                        | 读取最近一次布局认证状态                             |
| `getLayoutSnapshot()`                      | 读取认证布局的 graph/positions/dimensions/edgeRoutes |
| `insertNodeOnEdge(edgeId, node)`           | 拆边插入节点，返回编辑事务结果                       |
| `insertNodeAfterNode(nodeId, node)`        | 在节点扇出点后插入节点，拆开全部出边                 |
| `insertNodeBeforeNode(nodeId, node)`       | 在节点扇入点前插入节点，拆开全部入边                 |
| `moveNodeToEdge(nodeId, edgeId)`           | 移动节点到目标边                                     |
| `moveNodeAfterNode(nodeId, targetNodeId)`  | 移动节点到目标节点后方                               |
| `moveNodeBeforeNode(nodeId, targetNodeId)` | 移动节点到目标节点前方                               |
| `moveNodeToSite(nodeId, site)`             | 按落点移动节点，内部映射到对应 `moveNode*` 事务      |
| `insertNodeAtSite(site, node)`             | 按落点插入节点，内部映射到对应 `insertNode*` 事务    |
| `deleteNodes(nodeIds)`                     | 删除一个或多个节点并重连剩余图，返回编辑事务结果     |

## 编辑事务

所有编辑都走「候选图 → 整图校验 → 布局认证 → 提交」。任一步失败时原图保持不变，返回值包含失败原因。

```tsx
const result = await ref.current?.insertNodeOnEdge("a->b", {
  id: "new-node",
  data: { label: "新节点" },
});

if (!result?.ok) {
  console.error(result?.code, result?.reason);
}
```

`insertNodeAfterNode` 拆开节点全部出边生成 `node → new → 原后继`；`insertNodeBeforeNode` 拆开全部入边生成 `原前驱 → new → node`。`moveNodeToEdge/AfterNode/BeforeNode` 会先按删除语义摘除节点并重连原位置，再插入目标位置；`source/target/junction` 与不可交互节点不可移动。

`deleteNodes(nodeIds)` 以整体边界重连：链式节点折叠为 `pred → succ`；纯分叉 / 纯汇合节点直接连到前后驱；并行分支内删除节点按分支内链折叠，整条分支被删空时移除该分支，并行组只剩一条分支时自动合并为串行；多入多出的串行节点删除后，若导致相邻并行组直接相连，则插入一个 `type: "junction"`、`interactive: false` 的空白补位节点（`width/height = 1`）维持可布局结构。普通节点默认都允许删除（包括源、汇，结果是否仍满足单源单汇由事务校验兜底）；不可交互节点、删除全部节点以及重连会产生重复边的操作会被拒绝。候选图校验或布局认证失败时事务整体失败，原图保持不变。删除当前选中节点会同时清空选择。

`deletable` 是内置删除交互的 opt-in 开关：`true` 使用默认规则（允许删除可交互的中间节点）；传入函数时按节点/结构单独判定。`source/target` 结构节点和不可交互节点由画布内置禁止删除，不受 `deletable` 放行。

```ts
interface NodeStructure {
  /** 是否位于并行分支内 */
  parallel: boolean;
  /** 所在并行组的分支数；非并行节点为 0 */
  branchCount: number;
  /** 所在分支序号（从 0 开始）；非并行节点为 null */
  branchIndex: number | null;
  /** 所在分支的节点数；非并行节点为 null */
  branchSize: number | null;
  isSource: boolean;
  isTarget: boolean;
  interactive: boolean;
}
```

```tsx
<StDag defaultNodes={nodes} defaultEdges={edges} deletable />
```

需要业务限制时传函数（例如禁止删除并行分支节点）：

```tsx
<StDag
  defaultNodes={nodes}
  defaultEdges={edges}
  deletable={(_node, structure) => !structure.parallel}
/>
```

`deletable` 判定为 `false` 时，节点不显示内置删除按钮；`deleteNodes()` 遇到内置禁止或函数拒绝时返回 `undeletable-node`。结构信息会作为 `structure` prop 传给节点组件。

需要级联删除或删除前确认时传 `onBeforeDelete({ nodeIds, graph, nodeStructures })`：它在删除前基于当前完整图返回最终要删除的节点 id 数组（`nodeIds` 为本次直接请求删除的去重 id 集合），返回空数组表示取消删除；支持同步或返回 Promise。**内置删除按钮、自定义节点 `deleteNode()` 与 `deleteNodes()` 全部经过同一入口，返回的节点一次性原子删除、布局并提交**，不会逐个删除。最终集合统一校验 `deletable`/source/target 约束；回调抛错、返回非法值、异步期间图变化或校验/布局失败时整批回滚。`onDelete({ nodes, edges })` 仅在删除成功且实际删除节点后触发，回调参数是被删除的节点快照与实际移除的边，仅作业务通知，不负责状态更新；受控状态由 `onGraphChange` / `useStDagState` 同步。内部隐藏 junction 节点由删除事务自动清理或补位，不应由业务回调返回。

**受控与非受控：**

- **非受控模式**（`defaultNodes` / `defaultEdges`）：编辑事务直接提交到画布内部图，不需要外部状态。
- **受控模式**（传入 `nodes` / `edges`）：使用 `useStDagState` 维护完整图快照，其 `setGraph` 可直接传给 `StDag.onGraphChange`，也支持外部主动传入完整图或函数式更新；`setGraph` 内部会做图合法性校验并拒绝删除/替换已有 source/target 结构节点，非法更新不会写入状态。所有成功编辑（新增、移动、删除、级联删除）由 StDag 完成校验与布局后通过 `onGraphChange(nextGraph)` 一次性同步。

```tsx
import { StDag, useStDagState } from "st-dag";

function ControlledDag() {
  const { nodes, edges, setGraph } = useStDagState({
    nodes: initialNodes,
    edges: initialEdges,
  });

  return (
    <StDag
      nodes={nodes}
      edges={edges}
      onGraphChange={setGraph}
      deletable
      onBeforeDelete={onBeforeDelete}
    />
  );
}
```

`setGraph(update)`：`update` 可以是完整 `Graph` 或 `(previous) => next`；传给 `StDag.onGraphChange` 时接收编辑事务提交的完整图。校验失败会抛出错误且保持原状态；相同 `nodes`/`edges` 引用的更新会被忽略。

常见简单变更可直接使用 hook 提供的辅助方法，内部复用 `setGraph` 的校验：

- `updateNode(nodeId, patchOrUpdater)`：更新单个节点的非 `id` 字段（如 `data`/`type`），保持边与结构不变；不存在或试图修改 `id` 会抛错；
- `removeNodes(nodeIds)`：按 st-dag 删除语义重连剩余图（折叠串行链、收缩并行分支、必要时补 junction），删除 source/target 或不可删节点会抛错且不改状态。

```tsx
const { nodes, edges, setGraph, updateNode, removeNodes } = useStDagState(initialGraph);

updateNode("a", { data: { label: "新名称" } });
removeNodes(["b"]);
```

hook 返回值：`{ nodes, edges, setGraph, updateNode, removeNodes }`。

### 节点拖拽与移动点位

- 落点来源：内置布局快照上的插入/移动落点（按 `sites.enable` / `sites.filter` 过滤）。
- 落点映射：`useStDag()` 与 `StDagHandle` 上的 `moveNodeToSite(nodeId, site)` / `insertNodeAtSite(site, node)` 把 `Site` 统一映射到 `moveNode*` / `insertNode*` 编辑事务。
- 落点显示：唯一内置点位层 `SitesLayer` 在 `.st__viewport` 图坐标层直接渲染（位于 `.st__viewport-portal` 之后），点位与辅助线样式由 `StDag.sites.site` / `StDag.sites.line` 统一配置并转换为层内 CSS 变量。

**拖拽入口与节点幽灵（内置移动）**

- `moveSource="node"`（默认）：`movable` 且可交互时，外层 `NodeWrapper` 承载整节点指针拖拽；不会从节点内交互控件、`data-st-no-drag` 区域、`data-st-drag-handle` 或嵌套 `draggable` 元素启动。
- `moveSource="handle"`：整节点不作为拖拽源，由自定义节点在 `movable` 为 true 时渲染 `<NodeDragHandle nodeId={id} />`；只有抓手可拖。`NodeDragHandle` 可传 `disabled`、`title`、`children` 与 `nodeGhost`。
- 自定义抓手：`useNodeDragHandle({ nodeId, disabled?, nodeGhost? })` 返回 `onPointerDown` 与 `data-st-drag-handle`，展开到任意元素上即可。
- 移动使用指针事件，不写 `DataTransfer`，也不设置原生 `draggable`；`pointerdown` 后移动超过阈值才激活拖拽，`Escape` / `pointercancel` 取消，`pointerup` 在命中落点时提交事务。
- 边缘自动平移：由 `autoPanOnNodeMove` 决定开启（默认 `true`，设 `false` 关闭）；`autoPanSpeed` 仅控制最大速度（屏幕像素/秒，默认 900，帧率无关；非正数/非有限值等非法值回退默认速度，不会禁用功能）。拖拽激活后指针进入画布四边的 32px 边带时按压入深度连续平移视口，到边缘达到最大速度，角落合成速度不超过上限。平移范围限制在当前内容包围盒（节点矩形与边路由点）外扩 64px 屏幕余量内，到达某方向边界时只停止该方向（余量大于 fitView padding，避免边缘落点贴边不好操作）；已经在边界外时不强制拉回、朝内容方向仍可平移。指针滑出画布但在窗口内时保持最大速度；离开边带、`pointerup` / `pointercancel` / `Escape` / 窗口失焦即停止。平移期间每帧按新视口重算指针下的图坐标与落点命中：节点幽灵固定在指针下方，屏幕外落点滚入指针下即可高亮并松手提交；只改变视口，不进入几何历史。
- 节点幽灵 `NodeGhost` 渲染在画布视口层（图坐标），位于点位层之后并随画布 `zoom` 缩放；默认渲染单个 `.st__node-ghost` 元素（无额外包装），带 `data-st-node-ghost`、`data-node-id`、`data-over-target`，默认样式无高光与阴影，仅描边与填充：出现时先短暂保持节点尺寸的矩形轮廓，再收拢成圆形并让背景由透明淡入（`prefers-reduced-motion` 下跳过动画直接显示圆形）。
- `nodeGhost` 使用对象配置：`false` 关闭节点幽灵，或 `{ size?, render?, isMoving?, nodeGhostId?, nodeGhostWidth?, nodeGhostHeight?, nodeGhostX?, nodeGhostY? }`。最终尺寸只取 `nodeGhost.size`，默认 24（图坐标像素，随缩放变化），与点位和节点尺寸无关；默认出现动画初始轮廓仍取被拖动节点尺寸，再变形到最终尺寸。调试时可显式写 `isMoving: true` 等字段强制显示并覆盖位置/尺寸，未传字段跟随拖拽交互状态。
- `nodeGhost.render` 设置整节点幽灵内容，`NodeDragHandle.nodeGhost`（或 `useNodeDragHandle({ nodeGhost })`）按抓手覆盖内容、共用全局 `nodeGhost.size`；两者都接受 ReactNode 或 `({ node, size, width, height, left, top, overTarget }) => ReactNode`，其中 `size` 为解析后的幽灵尺寸，`width` / `height` 为幽灵图坐标宽高，`left` / `top` 为幽灵中心图坐标，可通过 `overTarget` 感知是否命中落点。自定义 render 直接返回自有 DOM，外层不额外包裹；由自定义 DOM 自行实现定位与样式（`position: absolute`、`left/top`、居中偏移、`pointer-events: none`），位于 `.st__viewport` 内自动随缩放。
- 默认 `.st__node-ghost` 的尺寸/位置由 `--st-node-ghost-size` / `--st-node-ghost-width` / `--st-node-ghost-height` / `--st-node-ghost-origin-width` / `--st-node-ghost-origin-height` 驱动，颜色由 `--st-node-ghost-border` / `--st-node-ghost-background` 控制；点位层通过 `isolation: isolate` 收敛层级，幽灵位于点位层之后，DOM 顺序即可压在点位之上，无需 z-index。

```tsx
<StDag
  nodes={nodes}
  edges={edges}
  movable
  moveSource="handle"
  nodeGhost={{
    size: 28,
    render: ({ node, size, left, top, overTarget }) => (
      <div
        data-over-target={overTarget}
        style={{
          position: "absolute",
          left,
          top,
          transform: "translate(-50%, -50%)",
          pointerEvents: "none",
        }}
      >
        {node?.id}
      </div>
    ),
  }}
  onMove={({ site, nodeId, result }) => {
    if (result.ok) setGraph(result.graph);
  }}
/>;

function CardNode({ id, movable, moveSource }: NodeProps) {
  return (
    <div>
      {movable && moveSource === "handle" && (
        <NodeDragHandle
          nodeId={id}
          nodeGhost={({ left, top }) => (
            <span
              style={{
                position: "absolute",
                left,
                top,
                transform: "translate(-50%, -50%)",
                pointerEvents: "none",
              }}
            >
              移动
            </span>
          )}
        />
      )}
      {/* 节点内容 */}
    </div>
  );
}
```

**点位配置（`sites`，内置）**

开启 `movable` 后无需挂载额外组件，`Viewport` 内只挂载唯一 `SitesLayer`。`StDag` 的 `sites` 统一控制点位启用、过滤、渲染与样式；`sites={false}` 等同 `sites={{ enable: false }}`，不使用点位：

- 缺省只在 `movable` 开启时补默认值：`sites` 未传 / 为空补 `{ enable: "node-move", filter: ["serial"] }`；`enable` 未传补 `"node-move"`；`filter` 未传补 `["serial"]`；
- `enable?: boolean | "node-move"`：控制是否启用/渲染；`"node-move"` 仅节点移动激活时启用；
- `filter?: PresetFilter | PresetFilter[] | ((site, { graph, helper }) => boolean)`：`PresetFilter` 为 `"serial" | "branch-edge" | "branch-middle"`；全部类型用三元素数组表达。`enable: "node-move"` 时无论 `filter` 如何配置都会叠加按被移动节点过滤；
- `renderSite(site, { active })`：替换整个点位内容，内容自行决定尺寸；外层定位与激活态由 `SitesLayer` 统一管理。不提供时渲染内置 `+` 标记（默认 24px）；
- `site`：只配置内置 `+` 标记配色，支持 `background`、`color` 与 `active.{ background, color }`；`line`：并行分支辅助线样式，支持默认态 `color`/`width`/`dash` 与激活态；
- `onSiteClick(site)`：新增态点位点击回调；
- 点位命中依据实际渲染的 site DOM，不再配置点位尺寸；点位生成不做线段长度阈值与碰撞去重，按顺序渲染，后者覆盖前者；辅助线与点位同帧渲染，由点位层覆盖线端。

```tsx
<StDag
  nodes={nodes}
  edges={edges}
  movable
  sites={{
    enable: "node-move",
    filter: ["serial", "branch-edge", "branch-middle"],
    site: {
      background: "#fff7ed",
      color: "#ea580c",
      active: { background: "#ea580c", color: "#fff" },
    },
    line: {
      color: "#fb923c",
      width: 2,
      dash: "6 4",
      active: { color: "#ea580c", width: 3, dash: "2 2" },
    },
  }}
  onGraphChange={setGraph}
/>
```

业务常显新增点位时传 `sites={{ enable: isEdit, filter: ..., renderSite: ..., onSiteClick: ... }}`，仍复用同一唯一 `SitesLayer`。节点移动提交前会确认目标 site 仍在当前 DOM 中渲染且存在，目标被过滤隐藏时不提交。目标定位仅保证内置布局引擎的路由输出。节点 id 重复、候选图非法或布局失败时事务自动回滚。`source/target/junction` 与不可交互节点不可移动。playground 的“画布内拖拽移动”示例演示整节点 / 抓手拖拽、自定义预览与点位配置。

节点选中只由点击触发：点击节点表面选中节点；点击节点内交互控件、拖拽抓手或 `data-st-no-select` 区域不改变选中，也不会冒泡清空画布选中。`NodeWrapper` 不设置 `role="button"` 或 `tabIndex`，避免与自定义节点内部控件争夺语义和键盘事件。节点移动使用 pointer 事件。复杂自定义控件可用 `data-st-no-drag` / `data-st-no-select` 标记或自行阻止事件。

## 附加组件

内置 `Background`、`Controls`、`MiniMap`、`NodeToolbar` 等，均以 `children` 形式传入 `<StDag>`：

```tsx
import { Background, Controls, MiniMap, StDag } from "st-dag";

<StDag defaultNodes={nodes} defaultEdges={edges} fitView>
  <Background variant="dots" gap={20} />
  <Controls />
  <MiniMap />
</StDag>;
```

- `Background`：`dots` 或 `grid`，随视口平移缩放；同时绘制画布底色。`color` 设置纹理前景色（默认 `#d4d4d8`），`backgroundColor` 设置画布底色（默认 `transparent`），两者落入背景层自身的 CSS 变量；画布根部固定透明，不挂 `Background` 时底色由外部容器负责。
- `Controls`：放大/缩小/重置为 100%/适配视口按钮，`position` 与 `showZoom` 等可按需配置；重置为 100% 按全局 `fitView` 的 `padding` 对齐内容，与 sidebar 等避让区保持一致；`offsetX` / `offsetY` 设置面板相对所停靠边的距离（px，默认 16，如 `position="bottom-right"` 时 `offsetX: 240` 表示距右边 240px）。
- `MiniMap`：缩略图，完整居中绘制节点与留白，视口框按比例绘制并由整个小地图边框统一裁剪，点击可平移定位；同样支持 `offsetX` / `offsetY` 设置相对停靠边的距离（默认 16）；`maxScale` 限制图坐标到缩略图像素的最大缩放比例（不传不限制，小内容时可保留四周留白、大内容仍铺满内区）；`viewportBorderColor` / `viewportBackgroundColor` 分别设置视口框边框色与背景色（默认 `#2563eb` / `rgb(37 99 235 / 12%)`），通过小地图根节点 CSS 变量生效。
- `NodeToolbar`：按 `selectedNodeId` 或显式 `nodeId` 定位到节点附近，`position` 按流向语义取 `source` / `target` / `start` / `end`，`align` 取 `start` / `center` / `end`；内容不随画布缩放。
- `ControlButton`：可放进 `Controls` 的自定义按钮，复用控制按钮样式。
- 自定义覆盖层可通过 `useStDagContext()` 读取 `viewport`、`canvasSize`、`selectedNodeId`、`direction`、`fitView`、`zoomIn`、`zoomOut`、`getLayoutSnapshot` 等能力。

### 定位语义

定位分两类，避免把“随画布方向变化”和“固定屏幕方位”混在一起：

- **流向语义**（相对节点/主轴）：用于 `NodeToolbar.position` 与 `Padding`。`source/target` 表示主轴上游/下游，随 `direction` 翻转；`start/end` 表示交叉轴两侧（横向图为上/下，纵向图为左/右），不随 `direction` 翻转。切换 `LR/TB/...` 时字段含义不变。
- **视口语义**（相对画布角落）：用于 `Controls` / `MiniMap` 的 `position`（如 `bottom-left`）与 `offsetX` / `offsetY`。固定屏幕方位，不随 `direction` 变化；`offsetX` / `offsetY` 是相对所停靠边的距离（px，默认 16，正数远离停靠边），只影响面板摆放，不参与视口计算；`position="none"` 时由外部定位，忽略这两个参数。

## 画布层

`ViewportPortal` 与 `OverlayPortal` 把内容挂到画布的两个固定图层，本身不内置具体 UI，不属于附加组件。

`NodeToolbar` 是节点工具栏的成品组件：按节点与视口自动定位，内置放置侧/对齐与事件处理。只需要“节点旁固定大小的工具条”时优先用它；两个 Portal 用来承载 NodeToolbar 覆盖不了的场景。

- `ViewportPortal`：视口层，使用图坐标（与节点 `position` 一致），随平移/缩放。常用：分组框与区域标签、节点注释、对齐参考线、世界坐标的拖拽落点与操作控件。
- `OverlayPortal`：覆盖层，使用屏幕坐标，不随平移/缩放。常用：图例/HUD、光标跟随提示、底部提示条、拖拽 DragOverlay，以及需要自定义锚定方式（多节点包围盒、边、光标）的浮层。

### ViewportPortal

```tsx
import { StDag, ViewportPortal, useNode } from "st-dag";

function NodeNote() {
  const node = useNode("a");
  if (!node) return null;
  return (
    <div style={{ position: "absolute", left: node.position.x, top: node.position.y - 28 }}>
      节点注释
    </div>
  );
}

<StDag defaultNodes={nodes} defaultEdges={edges}>
  <ViewportPortal>
    <NodeNote />
  </ViewportPortal>
</StDag>;
```

分组框同理：等布局 `certified` 后，用 `useNodes()` 取目标节点，交给 `getNodesBounds(nodes)` 计算包围盒（自动按 `measured ?? width/height` 解析尺寸），再画绝对定位的边框。

### OverlayPortal

屏幕空间内容直接按画布左上角定位，例如固定在角落的缩放 HUD：

```tsx
import { OverlayPortal, StDag, useViewport } from "st-dag";

function ZoomHud() {
  const { zoom } = useViewport();
  return (
    <div style={{ position: "absolute", right: 16, bottom: 16 }}>{Math.round(zoom * 100)}%</div>
  );
}

<StDag defaultNodes={nodes} defaultEdges={edges}>
  <OverlayPortal>
    <ZoomHud />
  </OverlayPortal>
</StDag>;
```

光标跟随提示、通知和拖拽 DragOverlay 也在这一层实现。确实需要跟随节点、但 `NodeToolbar` 的放置侧/对齐不够用时，再把图坐标投影成屏幕坐标：`left = node.position.x * zoom + viewport.x`，`top = node.position.y * zoom + viewport.y`。

覆盖层默认位于视口层之上，内容无需再设置 `z-index`；可交互内容要阻止 `pointerdown` / `click` / `wheel` 冒泡，否则会触发画布平移、清空选中或缩放。只读的图例、提示条设置 `pointer-events: none`，避免挡住画布拖拽。

## 导出图片（snapdom 示例）

st-dag 不内置截图 API；需要导出时，用 `@zumer/snapdom`（或 `html-to-image` 等 DOM 截图库）截取一个**按内容尺寸离屏渲染的导出画布**，不要截当前画布：

- 当前画布的视口层带 `translate/scale` 且被容器裁剪，直接截图的结果会随当前平移、缩放和容器尺寸变化。
- 导出画布尺寸 = 内容包围盒 + 四边 `padding`，`fitView` 用 `{ padding, minZoom: 1, maxZoom: 1 }` 固定 1:1，输出与视口状态无关。
- 导出画布不渲染 `Background`、`Controls`、`MiniMap`、点位等交互 UI；背景色直接传给 snapdom 的 `backgroundColor`（纯色填充，不是 `Background` 点阵/网格）。
- 等布局 `certified`、节点测量完成、`document.fonts.ready` 后再截取；导出画布挂在 `position: fixed; left: -100000px` 一类可测量但不可见的位置，不要用 `display: none`。
- `getNodesBounds` 只接受有正尺寸的节点；图中含 0×0 junction 等隐藏节点时，先过滤再计算包围盒。
- `ViewportPortal` 内容（如业务分组框）只有渲染进导出画布才会进图；渲染了就要把其超出节点包围盒的范围并入画布尺寸，并给 `fitView.padding` 对应方向补上外扩量，否则贴边会被裁。是否包含由业务在导出画布内条件渲染决定。
- 如果主画布外层包了业务自己的 `StDagProvider`，导出画布需另起一层独立 `StDagProvider` 或放在该 Provider 外，否则会复用主画布状态。
- `@zumer/snapdom` 需要业务自行安装，只在导出时按需加载。

```tsx
import { useCallback, useEffect, useRef, useState } from "react";
import {
  StDag,
  getNodesBounds,
  useLayoutStatus,
  useNodesInitialized,
  type StDagHandle,
} from "st-dag";
import "st-dag/style.css";

const EXPORT_ID = "st-dag-export";
const PADDING = 32;
const BACKGROUND = "#ffffff";

/** 导出画布尺寸就绪后，等布局认证、节点测量与字体就绪再截取 */
function ExportReady({ onReady }: { onReady: () => void }) {
  const certified = Boolean(useLayoutStatus()?.certified);
  const initialized = useNodesInitialized();
  useEffect(() => {
    if (!certified || !initialized) return;
    let cancelled = false;
    void (async () => {
      await document.fonts.ready;
      await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
      if (cancelled) return;
      const element = document.getElementById(EXPORT_ID);
      if (!element) return;
      const { snapdom } = await import("@zumer/snapdom");
      // dpr: 1 保证输出像素 = CSS 尺寸；需要高清图时调大 scale/dpr
      const shot = await snapdom(element, { backgroundColor: BACKGROUND, dpr: 1 });
      await shot.download({ format: "png", filename: "st-dag" });
      onReady();
    })();
    return () => {
      cancelled = true;
    };
  }, [certified, initialized, onReady]);
  return null;
}

export default function ExportableDag({ nodes, edges }) {
  const ref = useRef<StDagHandle>(null);
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);

  const startExport = () => {
    // 过滤 0×0 隐藏节点（junction 等），否则 getNodesBounds 返回 null
    const measured = (ref.current?.getNodes() ?? []).filter((node) => {
      const width = node.measured?.width ?? node.width;
      const height = node.measured?.height ?? node.height;
      return typeof width === "number" && width > 0 && typeof height === "number" && height > 0;
    });
    const bounds = getNodesBounds(measured);
    if (!bounds) return;
    setSize({
      width: Math.ceil(bounds.width + PADDING * 2),
      height: Math.ceil(bounds.height + PADDING * 2),
    });
  };

  const finishExport = useCallback(() => setSize(null), []);

  return (
    <>
      <button type="button" onClick={startExport}>
        导出 PNG
      </button>
      <StDag ref={ref} nodes={nodes} edges={edges} fitView />
      {size && (
        <div style={{ position: "fixed", left: -100000, top: 0 }} aria-hidden>
          <StDag
            id={EXPORT_ID}
            nodes={nodes}
            edges={edges}
            width={size.width}
            height={size.height}
            fitView={{ padding: PADDING, minZoom: 1, maxZoom: 1 }}
          >
            <ExportReady onReady={finishExport} />
          </StDag>
        </div>
      )}
    </>
  );
}
```

需要上传 Blob 时改用 `const blob = await shot.toBlob({ format: "png", scale: 1, dpr: 1 })`。含配置面板（padding、背景色）与可选 `ViewportPortal` 组框的完整示例见 `playground/src/demos/ExportImageDemo.tsx`。

## Provider 与 hooks

`StDag` 可以独立使用，也可以放在 `StDagProvider` 内；兄弟组件或 `children` 中可通过 hooks 读取画布状态和实例方法。

```tsx
import { StDag, StDagProvider, useEdges, useNodes, useStDag } from "st-dag";

function Inspector() {
  const nodes = useNodes();
  const edges = useEdges();
  const dag = useStDag();

  return (
    <div>
      <span>
        {nodes.length} 个节点 / {edges.length} 条边
      </span>
      <button onClick={() => dag.fitView()}>适配视口</button>
    </div>
  );
}

<StDagProvider>
  <StDag defaultNodes={nodes} defaultEdges={edges} />
  <Inspector />
</StDagProvider>;
```

也可以直接写在 `StDag` 的 `children` 中，无需外层 Provider：

```tsx
<StDag defaultNodes={nodes} defaultEdges={edges}>
  <Inspector />
</StDag>
```

可用 hooks：

- `useStDag()`：实例 facade，含 `fitView`、`zoomIn`、`zoomOut`、`getGraph`、`getNodes`、`getNode`、`getEdges`、`getEdge`、`selectNode`、`clearSelection`、`moveNodeToSite`、`insertNodeAtSite`、`insertNodeOnEdge`、`moveNodeToEdge`、`deleteNodes` 等。
- `useNodes()` / `useNode(id)`：带 `position`、`selected` 的节点。
- `useEdges()` / `useEdge(id)`：当前边。
- `useViewport()`：当前 `{ x, y, zoom }`。
- `useSelection()`：当前选中节点。
- `useNodesInitialized()`：节点是否已测量/可布局。
- `useLayoutStatus()`：最近一次布局认证状态。

一个 `StDagProvider` 对应一个画布实例；多个画布请分别包裹。

## 受控与非受控

大部分情况下非受控使用即可：

```tsx
<StDag defaultNodes={graph.nodes} defaultEdges={graph.edges} />
```

受控使用时，通过 `useStDagState` 维护通用 `nodes/edges`，并将 `setGraph` 作为 `onGraphChange` 传入；`setGraph` 会在内部校验图合法性并禁止删除/替换 source/target 结构节点。

```tsx
import { StDag, useStDagState } from "st-dag";

function App() {
  const { nodes, edges, setGraph } = useStDagState({
    nodes: initialNodes,
    edges: initialEdges,
  });
  return <StDag nodes={nodes} edges={edges} onGraphChange={setGraph} />;
}
```

## 自定义节点

```tsx
import { NodeDragHandle, type NodeProps, type NodeTypes } from "st-dag";

function CardNode({ id, data, deletable, movable, moveSource, structure, deleteNode }: NodeProps) {
  return (
    <div>
      {movable && moveSource === "handle" && <NodeDragHandle nodeId={id} />}
      {typeof data.label === "string" ? data.label : id}
      {structure.parallel && (
        <span>
          第 {structure.branchIndex! + 1} / {structure.branchCount} 条分支
        </span>
      )}
      {deletable && (
        <button type="button" onClick={() => void deleteNode()}>
          删除
        </button>
      )}
    </div>
  );
}

const nodeTypes: NodeTypes = { card: CardNode };

<StDag defaultNodes={nodes} defaultEdges={edges} nodeTypes={nodeTypes} />;
```

未注册 `type` 时使用默认节点，渲染 `data.label`；缺少 `label` 时显示节点 id。节点尺寸由 `ResizeObserver` 实测，也可以在节点数据里提供 `width` / `height` 作为固定尺寸；不设默认尺寸，未测量且未配置时节点不参与布局。尺寸与测量都以外层 `NodeWrapper`（节点盒）为准。

外层 `NodeWrapper` 统一承载定位、尺寸、交互状态与整节点拖拽源（`moveSource="node"` 时）：class 为 `st__node st__node--<type>`（`type` 默认为 `default`），并暴露 `data-selected`（`"true"` / `"false"`）、`data-interactive`、`data-draggable`（整节点可拖时为 `"true"`）以及原生的 `:hover` / `:active`。`NodeWrapper` 不设置 `role="button"` 或 `tabIndex`，节点选中由点击触发，点击节点内交互控件、拖拽抓手或 `[data-st-no-select]` 区域不会选中节点。基类 `.st__node` 不附加任何选中样式；状态样式由各类型自行实现（内置类型通过 `st__node--<type>`，自定义节点通过 `selected` prop 或类型选择器）。状态样式只做不改变盒子尺寸的反馈（如 `outline`、`box-shadow`、`border-color`，不改 `border-width`）。

内置类型 `default` / `source` / `target` 相当于内置的“自定义节点”：边框、背景、内边距、最小尺寸（`80×36`）、文字样式（12px 居中）等默认皮肤直接作用于 wrapper 的类型 class，不引入额外节点内容 class；悬停、选中状态也按类型 class 实现；这些类型名视为内置保留名，皮肤不属于公共 API，自定义类型不会命中。内置节点默认皮肤的颜色、圆角与阴影由 `--st-node-*` 变量驱动，可按需在 `.st-dag` 上覆盖。

自定义节点只渲染内部内容，wrapper 基类不提供默认皮肤和选中样式。配置了 `width` / `height` 时 wrapper 即最终节点盒，内容需要铺满（例如 `width: 100%; height: 100%; box-sizing: border-box`）；未配置时 wrapper 自动包裹内容。需要响应状态时，可用 `selected` prop，或用 `.st__node--<type>[data-selected="true"]`、`:hover`、`:focus-within` 等选择器；`--st-node-*` 变量可按需复用。

## 结构要求

`nodes/edges` 必须是 **可布局的两端串并联 stDAG**：单源单汇、可平面、可分解为串行链与一层并行组的组合。两组并行分支之间如果需要在汇合总线处继续接下一组，必须插入一个连接节点；不经过连接节点的全连接并行组会构成非 st-planar 图，被校验拒绝。连接节点可以注册一个不渲染内容的 `nodeTypes` 组件，把 `width` / `height` 设为 `1`，并设置 `interactive: false`；这样它只参与布局，不展示、不可点击、不可拖拽，视觉上就是两条总线之间的一条直线。画布内部构建布局专用的串并联分解，并使用唯一的主干/分叉/汇合布局，不需要额外传入布局结构或布局引擎。

```tsx
const nodes = ["Start", "A", "B1", "B2-1", "B2-2", "B3", "C", "End"].map((id) => ({
  id,
  data: { label: id },
}));

const edges = [
  { source: "Start", target: "A" },
  { source: "A", target: "B1" },
  { source: "A", target: "B2-1" },
  { source: "B2-1", target: "B2-2" },
  { source: "A", target: "B3" },
  { source: "B1", target: "C" },
  { source: "B2-2", target: "C" },
  { source: "B3", target: "C" },
  { source: "C", target: "End" },
];

<StDag defaultNodes={nodes} defaultEdges={edges} />;
```

不是串并联结构、包含嵌套并行组或空并行路径的图，即使可平面也会被 `validateStDag` 以 `not-layout-compatible` 拒绝。`LR` / `RL` / `TB` / `BT` 都基于同一套主干布局，通过坐标镜像/转置实现。

## 样式

样式从 `st-dag/style.css` 引入。根类名为 `.st-dag`，颜色、线宽、节点边框等由 CSS 变量驱动：

```css
.st-dag {
  --st-edge-stroke: #94a3b8;
  --st-edge-stroke-width: 1.5;
  --st-edge-stroke-hover: #475569;
  --st-edge-stroke-drop-target: #2563eb;
  --st-node-border: #d4d4d8;
  --st-node-border-selected: #2563eb;
  --st-node-radius: 6px;
}
```

边状态通过 `edgeStates` 按逻辑边 id 设置，会映射为 `data-edge-state`：

```tsx
<StDag defaultNodes={nodes} defaultEdges={edges} edgeStates={{ "a->b": "success" }} />
```

内置状态 `primary` / `success` / `error` / `warning` / `processing` / `default` 对应 `--st-edge-stroke-*` 变量，也可用自定义状态名在 CSS 中覆盖。

常用选择器：

- `.st__viewport`、`.st__edges`、`.st__nodes`
- `.st__edge[data-edge-id="a->b"]`、`.st__edge-path`
- `.st__node.st__node--<type>`、`.st__node[data-node-id="a"][data-selected="true"]`

内置校验器可以从最终 DOM/SVG 提取节点框、边路由与描边宽度，并独立复算几何验收结果。

## 公共导出

- 组件：`StDag`（默认导出与命名导出同名）、`StDagProvider`、`NodeDragHandle`
- 拖拽与受控状态：`useNodeDragHandle`、`useStDagState`、`StDag.sites` / `nodeGhost` / `autoPanOnNodeMove` / `autoPanSpeed` / `onMove`、`useStDag().moveNodeToSite` / `insertNodeAtSite`
- Hooks：`useStDag`、`useNodes`、`useNode`、`useEdges`、`useEdge`、`useViewport`、`useSelection`、`useNodesInitialized`、`useLayoutStatus`
- 辅助函数：`getNodesBounds`（自定义 Portal 内容计算节点整体包围盒）
- 附加组件：`Controls`、`ControlButton`、`Background`、`MiniMap`、`NodeToolbar`、`useStDagContext`
- 画布层：`OverlayPortal`、`ViewportPortal`
- 编辑、布局、校验与 DOM 几何纯函数属于内部实现，不对外导出；通过 `StDag` 实例方法与 hooks 使用
- 类型：保留 `StDag` 前缀的只有组件/实例绑定名称（`StDagProps`、`StDagHandle`、`StDagProviderProps`、`StDagContextValue`、`StDagSnapshot`）。领域类型不带前缀：`Node`、`Edge`、`Graph`、`Viewport`、`Direction`、`Dimensions`、`NodeProps`、`NodeTypes`、`PositionedNode`、`NodeStructure`、`NodeDragHandleProps`、`MoveSource`、`EdgeStates`、`Site`、`SiteOptions`、`SitesInput`、`DropEndpoint`、`MainDropSite`、`BranchDropSite`、`PresetFilter`、`SitesEnable`、`SitesFilter`、`SitesFilterContext`、`SitesOptions`、`ResolvedSites`、`BeforeDeleteParams`、`OnBeforeDelete`、`DeleteEvent`、`StDagStateInitial`、`StDagStateResult`、`StDagSetGraph`、`StDagNodeUpdate`、`MoveEvent`、`BuildInSiteRendererStyle`、`DropSiteLineStyle`、`DropSiteLineActiveStyle`、`SiteRenderState`、`NodeGhostRender`、`NodeGhostRenderProps`、`NodeGhostOptions`、`StartNodeMoveOptions`、`Padding`、`FitViewOptions`、`PanelPosition`、`LayoutSnapshot`、`CrossAlign`、`MainAlign`、`BranchOrder`、`LayoutOptions`、`LayoutInput`、`LayoutResult`、`LayoutStatus`、`LayoutPorts`、`LayoutEngine`、`SyncLayoutEngine`、`Validation`、`ValidationOptions`、`EditResult`、`EditResultCode`、`EditOutcome`、`EditSuccess`、`EditFailure`、`EditFailureCode` 等

## 0.x 命名迁移

- 移动与点位命名：统一到 `movable` 的 `move*` 前缀，并把“点位”统一为 `Site`：`dragSource` → `moveSource`、`moveTargets` → `sites`、`dragPreview` / `dragPreviewSize` → `movePreview`（对象 `{ size?, render? }`，`false` 关闭）、`getMoveTargets` → `getMoveSites`、`StDagInsertionSite` → `StDagSite`、`StDag.onEdit` → `StDag.onMove`（事件体改为 `{ nodeId, site, result }`）。内置点位由唯一 `SitesLayer` 在 `.st__viewport` 图坐标层直接渲染，配置统一为 `sites: { enable?, filter?, renderSite?, site?, line?, onSiteClick? }`；节点幽灵相关 DOM/CSS 钩子为 `data-st-node-ghost` / `.st__node-ghost` / `--st-node-ghost-*`，根节点状态为 `data-moving`。
- 节点幽灵命名：`movePreview` → `nodeGhost`（`NodeGhostOptions` / `NodeGhostRender` / `NodeGhostRenderProps`）、`NodeDragHandle.preview` / `useNodeDragHandle({ preview })` → `nodeGhost`；默认预览 DOM 收为单元素 `.st__node-ghost`，自定义 `render` 自行输出 DOM 与定位，不再包裹内容层。
- 类型去前缀：领域类型统一去掉 `StDag` 前缀（如 `StDagViewport` → `Viewport`、`StDagCrossAlign` → `CrossAlign`、`StDagNode` → `Node`、`StDagLayoutResult` → `LayoutResult`），`StDag` 前缀只保留在组件与实例绑定名称上；同时合并了 `general.ts` 与 `canvas.ts` 中重复的 `Viewport` 定义，统一从 `general.ts` 导出。运行时导出名不变。

## 限制

- 只接受单源单汇、可平面的 stDAG；普通 DAG、多源多汇、非平面图会被拒绝。
- 不提供自由 2D 拖动、任意摆放或增量布局；节点位置由布局引擎与编辑事务决定。
- 只支持可分解为串行链与一层并行组的串并联 stDAG；其他结构会被拒绝，不存在第二套布局 fallback。
- 几何提取不支持 path/SVG 自身的 `transform` 或 `viewBox`。
- 节点移动使用 pointer 事件（触屏可产生 pointer 事件）；节点选中不提供键盘等价操作。

## 开发

```bash
vp install
vp check
vp test run
vp run playground#build
vp pack
```

playground 覆盖基础布局、复杂串并联结构、方向、间距对齐、自定义节点、节点删除、画布内拖拽移动、非法图诊断、画布层、附加组件与 Provider + Hooks。
