import { useRef, useState } from "react";
import {
  Background,
  Controls,
  MiniMap,
  NodeDragHandle,
  NodeDropTargets,
  StDag,
  type StDagEdge,
  type StDagHandle,
  type StDagNode,
  type StDagNodeProps,
  type StDagNodeTypes,
} from "st-dag";
import { DemoScene } from "./shared.tsx";

function StartEndNode({ id, data }: StDagNodeProps) {
  const label = typeof data.label === "string" ? data.label : id;
  return <div aria-label={label} title={label} />;
}
type StepData = {
  nodes: { name?: string }[];
  action: string;
  desc?: string;
};
function StepNode({
  id,
  data,
  deletable,
  movable,
  dragSource,
  deleteNode,
}: StDagNodeProps<StepData>) {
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
      {movable && dragSource === "handle" && (
        <div className="demo-step-drag">
          <NodeDragHandle nodeId={id}>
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
              d="M4 4l8 8M12 4l-8 8"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
            />
          </svg>
        </button>
      )}
    </>
  );
}

const nodeTypes: StDagNodeTypes = {
  start: StartEndNode,
  step: StepNode,
  end: StartEndNode,
};

const nodes: StDagNode[] = [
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
  { id: "j", type: "junction", data: {}, width: 1, height: 1, interactive: false },
  // 第二组并行（偶数，4 路）
  {
    id: "transform",
    type: "step",
    data: { nodes: [{ name: "格式转换" }], action: "标准化输出格式" },
  },
  {
    id: "quality",
    type: "step",
    data: { nodes: [{ name: "质量检查" }, { name: "检查复核" }], action: "执行质量检查" },
  },
  {
    id: "result-summary",
    type: "step",
    data: { nodes: [{ name: "结果汇总" }], action: "生成结果汇总" },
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

const edges: StDagEdge[] = [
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
  { id: "e-j-transform", source: "j", target: "transform" },
  { id: "e-j-quality", source: "j", target: "quality" },
  { id: "e-quality-publish", source: "quality", target: "result-summary" },
  { id: "e-transform-publish", source: "transform", target: "metric-stat" },
  { id: "e-result-publish", source: "result-summary", target: "metric-stat" },
  { id: "e-metric-publish", source: "metric-stat", target: "publish" },
  { id: "e-publish-end", source: "publish", target: "end" },
];

export default function OrchestrationDemo() {
  const canvasRef = useRef<StDagHandle>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const selectedNode = nodes.find((node) => node.id === selected);

  return (
    <DemoScene
      actions={[
        <button key="fit" type="button" onClick={() => canvasRef.current?.fitView()}>
          适配视口
        </button>,
        <span key="selected">
          选中：
          {selectedNode && typeof selectedNode.data?.label === "string"
            ? selectedNode.data.label
            : "无"}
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
        rankGap={120}
        nodeGap={16}
        onSelectionChange={setSelected}
        style={{
          ["--st-dag-edge-stroke" as string]: "#eaeaea",
          ["--st-dag-edge-stroke-hover" as string]: "#eaeaea",
          ["--st-dag-edge-stroke-width" as string]: "2",
          ["--st-dag-edge-stroke-width-hover" as string]: "2",
        }}
      >
        <NodeDropTargets />
        <Background variant="dots" gap={20} size={1} />
        <Controls />
        <MiniMap />
      </StDag>
    </DemoScene>
  );
}
