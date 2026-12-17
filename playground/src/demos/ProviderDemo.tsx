import {
  StDag,
  StDagProvider,
  useEdges,
  useLayoutStatus,
  useNodes,
  useNodesInitialized,
  useSelection,
  useStDag,
} from "st-dag";
import { BASIC_GRAPH, DemoScene } from "./shared.tsx";

function ProviderDemoInner() {
  const nodes = useNodes();
  const edges = useEdges();
  const selection = useSelection();
  const initialized = useNodesInitialized();
  const status = useLayoutStatus();
  const dag = useStDag();
  const selectedLabel = typeof selection?.data?.label === "string" ? selection?.data?.label : null;

  return (
    <DemoScene
      actions={[
        <span key="nodes">节点 {nodes.length}</span>,
        <span key="edges">边 {edges.length}</span>,
        <span key="init">{initialized ? "已测量" : "测量中"}</span>,
        <span key="cert">{status?.certified ? "认证通过" : "未认证"}</span>,
        <span key="sel">选中：{selectedLabel ?? "无"}</span>,
        <button key="fit" type="button" onClick={() => dag.fitView()}>
          适配视口
        </button>,
      ]}
    >
      <StDag
        defaultNodes={BASIC_GRAPH.nodes}
        defaultEdges={BASIC_GRAPH.edges}
        fitView
        style={{ height: "100%" }}
      />
    </DemoScene>
  );
}

/** Provider + hooks：画布与外层检查器共享同一份状态 */
export default function ProviderDemo() {
  return (
    <StDagProvider>
      <ProviderDemoInner />
    </StDagProvider>
  );
}
