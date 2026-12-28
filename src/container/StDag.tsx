import { useId } from "react";
import type { CSSProperties } from "react";
import StDagHandleBridge from "../components/StDagHandleBridge.tsx";
import StoreUpdater from "../components/StoreUpdater.tsx";
import type { StDagProps } from "../types/canvas.ts";
import PanLayer from "./PanLayer.tsx";
import Viewport from "./Viewport.tsx";
import Wrapper from "./Wrapper.tsx";
import ZoomLayer from "./ZoomLayer.tsx";

/**
 * 基于 nodes/edges 的 stDAG 画布骨架。
 *
 * 渲染链路：本地图状态 -> validateStDag -> layoutEngine -> 仅渲染 certified 结果。
 * 全局状态由 StDagProvider 的四层 Context 承载，各图层直接消费状态。
 */
function StDag(props: StDagProps) {
  const { ref, children, id, style, className, width, height, ...rest } = props;
  const reactId = useId();
  const uid = id ?? `st-dag-${reactId.replace(/:/g, "")}`;
  const rootClassName = className ? `st-dag ${className}` : "st-dag";
  const rootStyle: CSSProperties = { width, height, ...style };

  return (
    <div id={uid} className={rootClassName} style={rootStyle} data-testid="st-dag">
      <Wrapper uid={uid} initialProps={props}>
        <StDagHandleBridge handleRef={ref} />
        <StoreUpdater {...rest} width={width} height={height} uid={uid} />
        <ZoomLayer>
          <PanLayer>
            <Viewport />
          </PanLayer>
        </ZoomLayer>
        {children}
        <div className="st__overlay-portal" data-st-overlay-portal />
      </Wrapper>
    </div>
  );
}

export default StDag;
