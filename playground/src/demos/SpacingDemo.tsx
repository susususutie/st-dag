import { useEffect, useRef, useState } from "react";
import {
  StDag,
  type StDagCrossAlign,
  type StDagHandle,
  type StDagMainAlign,
  type StDagLayoutStatus,
  type StDagNode,
} from "st-dag";
import {
  DemoChips,
  DemoRange,
  DemoScene,
  DemoSwitch,
  defaultNode,
  edge,
  junctionNode,
} from "./shared.tsx";

type SizeMode = "same" | "mixed";

const EDGES = [
  edge("s", "a1"),
  edge("a1", "a2"),
  edge("s", "b1"),
  edge("b1", "b2"),
  edge("s", "c1"),
  edge("c1", "c2"),
  edge("c2", "c3"),
  edge("a2", "j"),
  edge("b2", "j"),
  edge("c3", "j"),
  edge("j", "d1"),
  edge("j", "e1"),
  edge("d1", "d2"),
  edge("d2", "t"),
  edge("e1", "e2"),
  edge("e2", "t"),
];

/** 1×1 连接点：满足 st-planar 拓扑，但不显示卡片 */
/** 全部节点同尺寸，作为对齐基线：3 条奇数分支 + 2 条偶数分支 */
const SAME_SIZE_NODES: StDagNode[] = [
  { id: "s", type: "source", data: { label: "开始" }, width: 120, height: 40 },
  defaultNode("a1", 120, 40),
  defaultNode("a2", 120, 40),
  defaultNode("b1", 120, 40),
  defaultNode("b2", 120, 40),
  defaultNode("c1", 120, 40),
  defaultNode("c2", 120, 40),
  defaultNode("c3", 120, 40),
  junctionNode("j"),
  defaultNode("d1", 120, 40),
  defaultNode("d2", 120, 40),
  defaultNode("e1", 120, 40),
  defaultNode("e2", 120, 40),
  { id: "t", type: "target", data: { label: "结束" }, width: 120, height: 40 },
];

/** 分支长度与节点宽高都不同，用于观察两种对齐的差异 */
const MIXED_SIZE_NODES: StDagNode[] = [
  { id: "s", type: "source", data: { label: "开始" }, width: 120, height: 40 },
  defaultNode("a1", 220, 66),
  defaultNode("a2", 220, 154),
  defaultNode("b1", 220, 66),
  defaultNode("b2", 220, 110),
  defaultNode("c1", 220, 66),
  defaultNode("c2", 220, 110),
  defaultNode("c3", 220, 66),
  junctionNode("j"),
  defaultNode("d1", 320, 66),
  defaultNode("d2", 220, 66),
  defaultNode("e1", 220, 72),
  defaultNode("e2", 220, 66),
  { id: "t", type: "target", data: { label: "结束" }, width: 120, height: 40 },
];

const CROSS_ALIGNS: Array<{ value: StDagCrossAlign; label: string }> = [
  { value: "start", label: "起始" },
  { value: "center", label: "居中" },
  { value: "end", label: "末尾" },
];

const MAIN_ALIGNS: Array<{ value: StDagMainAlign; label: string }> = [
  { value: "source", label: "起始" },
  { value: "center", label: "居中" },
  { value: "target", label: "末尾" },
  { value: "space-between", label: "两端" },
];

/** 间距与对齐：rankGap / nodeGap / crossAlign（交叉轴）/ mainAlign（主轴） */
export default function SpacingDemo() {
  const canvasRef = useRef<StDagHandle>(null);
  const [sizeMode, setSizeMode] = useState<SizeMode>("same");
  const [rankGap, setRankGap] = useState(80);
  const [nodeGap, setNodeGap] = useState(24);
  const [crossAlign, setCrossAlign] = useState<StDagCrossAlign>("center");
  const [mainAlign, setMainAlign] = useState<StDagMainAlign>("source");
  const [status, setStatus] = useState<StDagLayoutStatus | null>(null);
  const fitPendingRef = useRef(true);

  useEffect(() => {
    if (!status?.certified || !fitPendingRef.current) return;
    // 只在图/间距变化后适配；crossAlign/mainAlign 切换不重新 fitView，避免包围盒变化导致视口跳动。
    fitPendingRef.current = false;
    canvasRef.current?.fitView();
  }, [status]);

  const nodes = sizeMode === "same" ? SAME_SIZE_NODES : MIXED_SIZE_NODES;
  const metrics = status?.validation?.metrics;

  return (
    <DemoScene
      actions={[
        <DemoSwitch
          key="size"
          label="节点尺寸"
          checked={sizeMode === "mixed"}
          offLabel="相同"
          onLabel="不同"
          onChange={(checked) => {
            fitPendingRef.current = true;
            setSizeMode(checked ? "mixed" : "same");
          }}
        />,
        <DemoRange
          key="rankGap"
          label="rankGap"
          min={40}
          max={200}
          step={10}
          value={rankGap}
          suffix="px"
          onChange={(v) => {
            fitPendingRef.current = true;
            setRankGap(v);
          }}
        />,
        <DemoRange
          key="nodeGap"
          label="nodeGap"
          min={8}
          max={72}
          step={4}
          value={nodeGap}
          suffix="px"
          onChange={(v) => {
            fitPendingRef.current = true;
            setNodeGap(v);
          }}
        />,
        <DemoChips
          key="crossAlign"
          label="主干对齐"
          value={crossAlign}
          options={CROSS_ALIGNS}
          onChange={setCrossAlign}
        />,
        <DemoChips
          key="mainAlign"
          label="分支对齐"
          value={mainAlign}
          options={MAIN_ALIGNS}
          onChange={setMainAlign}
        />,
        metrics ? (
          <span key="metrics">
            交叉 {metrics.crossings} · 折点 {metrics.bends} · 节点最小间距{" "}
            {metrics.minNodeGap === null ? "—" : Math.round(metrics.minNodeGap)}
          </span>
        ) : null,
      ]}
    >
      <StDag
        ref={canvasRef}
        nodes={nodes}
        edges={EDGES}
        rankGap={rankGap}
        nodeGap={nodeGap}
        crossAlign={crossAlign}
        mainAlign={mainAlign}
        fitView
        style={{ height: "100%" }}
        onLayoutStatus={setStatus}
      />
    </DemoScene>
  );
}
