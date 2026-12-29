import type { CSSProperties } from "react";
import useViewport from "../hooks/useViewport.ts";

export interface BackgroundProps {
  /** 背景纹理，默认 "dots" */
  variant?: "dots" | "grid";
  /** 纹理间距（画布坐标），默认 20 */
  gap?: number;
  /** 点半径或网格线宽（画布坐标），默认 1 */
  size?: number;
  /** 纹理前景色，默认 #d4d4d8 */
  color?: string;
  /** 画布底色，默认 transparent */
  backgroundColor?: string;
}

/** 随视口平移/缩放的背景层，只通过 StDag 的子节点挂载；同时负责绘制画布底色 */
export default function Background({
  variant = "dots",
  gap = 20,
  size = 1,
  color = "#d4d4d8",
  backgroundColor = "transparent",
}: BackgroundProps) {
  const viewport = useViewport();
  const zoom = viewport.zoom > 0 ? viewport.zoom : 1;
  const step = Math.max(1, gap * zoom);
  const thickness = Math.max(0.5, size * zoom);
  const offsetX = viewport.x % step;
  const offsetY = viewport.y % step;

  const style: CSSProperties & Record<`--${string}`, string> = {
    "--st-background-foreground": color,
    "--st-background": backgroundColor,
    backgroundSize: `${step}px ${step}px`,
    backgroundPosition: `${offsetX}px ${offsetY}px`,
    backgroundImage:
      variant === "grid"
        ? `linear-gradient(to right, var(--st-background-foreground) ${thickness}px, transparent ${thickness}px), linear-gradient(to bottom, var(--st-background-foreground) ${thickness}px, transparent ${thickness}px)`
        : `radial-gradient(circle, var(--st-background-foreground) ${thickness}px, transparent ${thickness}px)`,
  };

  return <div className="st__background" data-variant={variant} style={style} aria-hidden />;
}
