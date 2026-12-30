import { useState } from "react";
import type { ReactNode } from "react";
import BasicDemo from "./demos/BasicDemo.tsx";
import FitViewDemo from "./demos/FitViewDemo.tsx";
import ComplexStructureDemo from "./demos/ComplexStructureDemo.tsx";
import DirectionDemo from "./demos/DirectionDemo.tsx";
import SpacingDemo from "./demos/SpacingDemo.tsx";
import CustomNodesDemo from "./demos/CustomNodesDemo.tsx";
import DeletionDemo from "./demos/DeletionDemo.tsx";
import DragMoveBasicDemo from "./demos/DragMoveBasicDemo.tsx";
import DragMoveTargetsDemo from "./demos/DragMoveTargetsDemo.tsx";
import DragMoveHandleDemo from "./demos/DragMoveHandleDemo.tsx";
import DragMoveDropPointsDemo from "./demos/DragMoveDropPointsDemo.tsx";
import BackgroundDemo from "./demos/BackgroundDemo.tsx";
import ControlsDemo from "./demos/ControlsDemo.tsx";
import MiniMapDemo from "./demos/MiniMapDemo.tsx";
import NodeToolbarDemo from "./demos/NodeToolbarDemo.tsx";
import ViewportPortalDemo from "./demos/ViewportPortalDemo.tsx";
import OverlayPortalDemo from "./demos/OverlayPortalDemo.tsx";
import OrchestrationDemo from "./demos/OrchestrationDemo.tsx";
import ExportImageDemo from "./demos/ExportImageDemo.tsx";

interface Scene {
  key: string;
  label: string;
  render: ReactNode;
}

const SCENES: Array<{ group: string; items: Scene[] }> = [
  {
    group: "基础",
    items: [
      { key: "basic", label: "校验 + 分层正交布局", render: <BasicDemo /> },
      { key: "fit-view", label: "fitView 适配视口", render: <FitViewDemo /> },
    ],
  },
  {
    group: "布局",
    items: [
      { key: "complex-structure", label: "复杂串并联结构", render: <ComplexStructureDemo /> },
      { key: "direction", label: "方向 LR / TB / RL / BT", render: <DirectionDemo /> },
      { key: "spacing", label: "间距与对齐", render: <SpacingDemo /> },
    ],
  },
  {
    group: "节点",
    items: [
      { key: "custom-nodes", label: "自定义节点", render: <CustomNodesDemo /> },
      { key: "deletion", label: "节点删除", render: <DeletionDemo /> },
    ],
  },
  {
    group: "节点拖拽移动",
    items: [
      { key: "drag-move-basic", label: "基础拖拽移动", render: <DragMoveBasicDemo /> },
      { key: "drag-move-targets", label: "自定义落点样式", render: <DragMoveTargetsDemo /> },
      { key: "drag-move-handle", label: "自定义拖拽抓手", render: <DragMoveHandleDemo /> },
      { key: "drag-move-points", label: "移动落点筛选", render: <DragMoveDropPointsDemo /> },
    ],
  },
  {
    group: "画布层",
    items: [
      { key: "viewport-portal", label: "ViewportPortal 视口层", render: <ViewportPortalDemo /> },
      { key: "overlay-portal", label: "OverlayPortal 覆盖层", render: <OverlayPortalDemo /> },
    ],
  },
  {
    group: "附加组件",
    items: [
      { key: "background", label: "Background 背景", render: <BackgroundDemo /> },
      { key: "controls", label: "Controls 控制器", render: <ControlsDemo /> },
      { key: "minimap", label: "MiniMap 缩略图", render: <MiniMapDemo /> },
      { key: "node-toolbar", label: "NodeToolbar 节点工具栏", render: <NodeToolbarDemo /> },
    ],
  },
  {
    group: "应用示例",
    items: [{ key: "orchestration", label: "编排流程", render: <OrchestrationDemo /> }],
  },
  {
    group: "扩展",
    items: [{ key: "export-image", label: "导出图片（snapdom）", render: <ExportImageDemo /> }],
  },
];

const FLAT_SCENES = SCENES.flatMap((group) =>
  group.items.map((item) => ({ ...item, group: group.group })),
);

export default function App() {
  const [active, setActive] = useState(FLAT_SCENES[0].key);
  const current = FLAT_SCENES.find((scene) => scene.key === active) ?? FLAT_SCENES[0];

  return (
    <div className="demo-app">
      <header className="demo-header">
        <div className="demo-title">
          <span className="demo-logo">stDAG</span>
          <h1>st-dag Playground</h1>
          <span className="demo-subtitle">单源单汇、可平面 stDAG 的正交画布</span>
        </div>
      </header>
      <div className="demo-layout">
        <nav className="demo-sidebar">
          {SCENES.map((group) => (
            <div key={group.group} className="demo-sidebar-group">
              <div className="demo-sidebar-title">{group.group}</div>
              {group.items.map((item) => (
                <button
                  key={item.key}
                  className={
                    item.key === active
                      ? "demo-sidebar-item demo-sidebar-item--active"
                      : "demo-sidebar-item"
                  }
                  onClick={() => setActive(item.key)}
                >
                  {item.label}
                </button>
              ))}
            </div>
          ))}
        </nav>
        <main className="demo-body">
          <div className="demo-body-scene">{current.render}</div>
        </main>
      </div>
    </div>
  );
}
