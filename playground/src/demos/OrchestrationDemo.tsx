import { useRef, useState } from "react";
import {
  Background,
  Controls,
  MiniMap,
  NodeDragHandle,
  StDag,
  type Edge,
  type StDagHandle,
  type Node,
  type NodeProps,
  type NodeTypes,
} from "st-dag";
import { DemoScene } from "./shared.tsx";

/**
 * 
1.初始布局，id排序，a,b在分支c前
  —a-b-
-｜    |-
  -c---
2.节点a移动到c后，排序还是b分支在前，c,a分支在后
  —b---
-｜    |-
  -c-a-
3.节点c移到b后，期待保持分支位置，b,c分支在前，a在后，
  —b-c-
-｜    |-
  -a---
3.实际效果是拖动结束后，因为id排序，b,c分支被拍到后面，a分支排到前面。从2.步到3.步，显示效果上拖动完成后上面分支还是一个节点，下面分支还是两个节点
  -a---
-｜    |-
  —b-c-
 */

function StartEndNode({ id, data }: NodeProps) {
  const label = typeof data.label === "string" ? data.label : id;
  return <div aria-label={label} title={label} />;
}
type StepData = {
  nodes: { name?: string }[];
  action: string;
  desc?: string;
};
function StepNode({ id, data, deletable, movable, moveSource, deleteNode }: NodeProps<StepData>) {
  return (
    <>
      <div className="nodes">
        {data.nodes.map((node) => (
          <div className="item" key={node.name}>
            <div className="color"></div>
            <div className="icon"></div>
            <div className="name">{node.name}</div>
          </div>
        ))}
      </div>
      <div className="action">
        <svg
          className="icon"
          viewBox="0 0 1024 1024"
          width="1em"
          height="1em"
          fill="currentColor"
          aria-hidden="true"
        >
          <path d="M715.8 493.5L335 165.1c-14.2-12.2-35-1.2-35 18.5v656.8c0 19.7 20.8 30.7 35 18.5l380.8-328.4c10.9-9.4 10.9-27.6 0-37z" />
        </svg>
        <span className="label">{data.action}</span>
      </div>
      {data.desc ? <div className="desc">{data.desc}</div> : null}
      {movable && moveSource === "handle" && (
        <div className="demo-step-drag">
          <NodeDragHandle
            nodeId={id}
            nodeGhost={({ left, top }) => (
              <span className="demo-node-ghost" style={{ left, top }} />
            )}
          >
            <svg viewBox="0 0 16 16" aria-hidden="true" focusable="false">
              <path
                d="M8 2.5v11M2.5 8h11M5.8 4.7L8 2.5l2.2 2.2M5.8 11.3L8 13.5l2.2-2.2M4.7 5.8L2.5 8l2.2 2.2M11.3 5.8L13.5 8l-2.2 2.2"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.4"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </NodeDragHandle>
        </div>
      )}
      {deletable && (
        <button
          type="button"
          className="demo-step-delete"
          aria-label="删除节点"
          title="删除节点"
          onPointerDown={(event) => event.stopPropagation()}
          onKeyDown={(event) => event.stopPropagation()}
          onClick={(event) => {
            event.stopPropagation();
            void deleteNode();
          }}
        >
          <svg viewBox="0 0 16 16" aria-hidden="true" focusable="false">
            <path
              d="M2.8 4.3h10.4M6.3 4.3V3h3.4v1.3M5 4.3v8.2a1.2 1.2 0 0 0 1.2 1.2h3.6a1.2 1.2 0 0 0 1.2-1.2V4.3M7 6.8v4M9 6.8v4"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.4"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </button>
      )}
    </>
  );
}

/** 拖动目标标记：圆环 + 中心点 + 四向短刻度；拖动悬停时中心点放大 */
function DropTargetIcon({ active }: { active: boolean }) {
  return (
    <svg viewBox="0 0 16 16" width="18" height="18" aria-hidden="true" focusable="false">
      <circle cx="8" cy="8" r="5.4" fill="none" stroke="currentColor" strokeWidth="1.5" />
      <circle cx="8" cy="8" r={active ? 2.1 : 1.5} fill="currentColor" />
      <path
        d="M8 1.6v2M8 12.4v2M1.6 8h2M12.4 8h2"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
    </svg>
  );
}

const nodeTypes: NodeTypes = {
  start: StartEndNode,
  step: StepNode,
  end: StartEndNode,
};

const nodes: Node[] = [
  { id: "start", type: "start" },
  {
    id: "ingest",
    type: "step",
    data: { nodes: [{ name: "数据接入" }], action: "读取源数据" },
  },
  // 第一组并行（奇数，3 路）
  {
    id: "backup-full",
    type: "step",
    data: { nodes: [{ name: "全量备份" }], action: "执行全量备份" },
  },
  {
    id: "sync-incr",
    type: "step",
    data: { nodes: [{ name: "增量同步" }], action: "同步增量数据" },
  },
  {
    id: "log-archive",
    type: "step",
    data: { nodes: [{ name: "日志归档" }], action: "归档运行日志" },
  },
  {
    id: "backup-check",
    type: "step",
    data: { nodes: [{ name: "备份校验" }], action: "校验备份完整性" },
  },
  // 隐藏连接点：连接两组并行节点组
  { id: "j", type: "junction", width: 0, height: 0, interactive: false },
  // 第二组并行（偶数，4 路）
  {
    id: "c",
    type: "step",
    data: { nodes: [{ name: "C格式转换" }], action: "标准化输出格式" },
  },
  {
    id: "a",
    type: "step",
    data: { nodes: [{ name: "A质量检查" }, { name: "检查复核" }], action: "执行质量检查" },
  },
  {
    id: "b",
    type: "step",
    data: { nodes: [{ name: "B结果汇总" }], action: "生成结果汇总" },
  },
  {
    id: "metric-stat",
    type: "step",
    data: { nodes: [{ name: "指标统计" }], action: "统计运行指标" },
  },
  {
    id: "publish",
    type: "step",
    data: { nodes: [{ name: "服务发布" }], action: "发布到目标环境" },
  },
  { id: "end", type: "end" },
];

const edges: Edge[] = [
  { id: "e-start-ingest", source: "start", target: "ingest" },
  // 第一组并行（奇数）：3 路
  { id: "e-ingest-full", source: "ingest", target: "backup-full" },
  { id: "e-ingest-incr", source: "ingest", target: "sync-incr" },
  { id: "e-ingest-log", source: "ingest", target: "log-archive" },
  { id: "e-full-check", source: "backup-full", target: "backup-check" },
  { id: "e-check-j", source: "backup-check", target: "j" },
  { id: "e-incr-j", source: "sync-incr", target: "j" },
  { id: "e-log-j", source: "log-archive", target: "j" },
  // 第二组并行（偶数）：4 路
  { id: "e-j-c", source: "j", target: "c" },
  { id: "e-j-a", source: "j", target: "a" },
  { id: "e-a-publish", source: "a", target: "b" },
  { id: "e-c-publish", source: "c", target: "metric-stat" },
  { id: "e-result-publish", source: "b", target: "metric-stat" },
  { id: "e-metric-publish", source: "metric-stat", target: "publish" },
  { id: "e-publish-end", source: "publish", target: "end" },
];

export default function OrchestrationDemo() {
  const canvasRef = useRef<StDagHandle>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const selectedNode = nodes.find((node) => node.id === selected);
  const selectedStep = selectedNode?.data as StepData | undefined;

  return (
    <DemoScene
      actions={[
        <button key="fit" type="button" onClick={() => canvasRef.current?.fitView()}>
          适配视口
        </button>,
        <span key="selected">
          选中：{selectedNode ? (selectedStep?.action ?? selectedNode.id) : "无"}
        </span>,
      ]}
    >
      <StDag
        ref={canvasRef}
        defaultNodes={nodes}
        defaultEdges={edges}
        nodeTypes={nodeTypes}
        deletable
        movable
        fitView
        dropSites={{
          size: 30,
          enabled: ["serial", "branch-edge", "branch-middle"],
          options: {
            line: { color: "#49b9ad", active: { color: "#49b9ad" } },
          },
          renderSite: (_, { active }) => (
            <div
              style={{
                boxSizing: "border-box",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                width: "100%",
                height: "100%",
                border: "1px solid #49b9ad",
                borderRadius: 999,
                background: active ? "#49b9ad" : "#fff",
                color: active ? "#fff" : "#49b9ad",
                boxShadow: "0 1px 4px rgb(73 185 173 / 35%)",
              }}
            >
              <DropTargetIcon active={active} />
            </div>
          ),
        }}
        rankGap={120}
        nodeGap={16}
        onSelectionChange={setSelected}
        style={{
          ["--st-edge-stroke" as string]: "#eaeaea",
          ["--st-edge-stroke-hover" as string]: "#eaeaea",
          ["--st-edge-stroke-width" as string]: "2",
          ["--st-edge-stroke-width-hover" as string]: "2",
        }}
      >
        <Background variant="dots" gap={20} size={1} />
        <Controls />
        <MiniMap />
      </StDag>
    </DemoScene>
  );
}
