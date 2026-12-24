/** 节点拖动靠近画布边缘时的视口自动平移（速度单位为屏幕像素/秒） */

export const DEFAULT_AUTO_PAN_SPEED = 900;
export const AUTO_PAN_EDGE_THRESHOLD = 32;
/** 自动平移时允许超出内容包围盒的屏幕余量；不复用 fitView padding，给最边缘落点留出操作空间 */
export const AUTO_PAN_BOUNDS_MARGIN = 64;

export interface AutoPanVelocity {
  /** 视口平移速度：正值让视口右移（内容右移、露出左侧内容） */
  x: number;
  /** 视口平移速度：正值让视口下移（内容下移、露出上方内容） */
  y: number;
}

export interface AutoPanBounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

function limitAxis(current: number, delta: number, lower: number, upper: number): number {
  // 两个方向各自用对应边界截断：当前已越过该方向边界时不再向外移动
  if (delta < 0) return current <= lower ? current : Math.max(lower, current + delta);
  if (delta > 0) return current >= upper ? current : Math.min(upper, current + delta);
  return current;
}

/**
 * 按内容包围盒限制自动平移后的视口位置。
 *
 * 允许视口在包围盒四周多显示 margin 屏幕像素；到达某一方向边界时只停止该方向，
 * 已在边界外时不强制拉回、朝内容方向仍可平移。x、y 轴独立截断。
 */
export function clampAutoPanViewport(
  current: { x: number; y: number },
  delta: { x: number; y: number },
  bounds: AutoPanBounds,
  zoom: number,
  canvasSize: { width: number; height: number },
  margin = AUTO_PAN_BOUNDS_MARGIN,
): { x: number; y: number } {
  if (
    !Number.isFinite(zoom) ||
    zoom <= 0 ||
    canvasSize.width <= 0 ||
    canvasSize.height <= 0 ||
    margin < 0
  ) {
    return { x: current.x, y: current.y };
  }
  const lowerX = canvasSize.width - margin - bounds.maxX * zoom;
  const upperX = margin - bounds.minX * zoom;
  const lowerY = canvasSize.height - margin - bounds.maxY * zoom;
  const upperY = margin - bounds.minY * zoom;
  return {
    x: limitAxis(current.x, delta.x, lowerX, upperX),
    y: limitAxis(current.y, delta.y, lowerY, upperY),
  };
}

function axisVelocity(
  position: number,
  size: number,
  edgeThreshold: number,
  maxSpeed: number,
): number {
  if (size <= 0 || maxSpeed <= 0 || edgeThreshold <= 0) return 0;
  // 容器小于两倍边带时各占一半，避免左右/上下边带重叠产生方向跳变
  const band = Math.min(edgeThreshold, size / 2);
  if (position < band) {
    return (Math.min(band - position, band) / band) * maxSpeed;
  }
  if (position > size - band) {
    return -(Math.min(position - (size - band), band) / band) * maxSpeed;
  }
  return 0;
}

/**
 * 计算指针在画布内的视口平移速度。
 *
 * 指针在边带内时速度随压入深度线性增长，到达边缘达到 maxSpeed，超出画布后保持
 * maxSpeed；两个轴同时触发时把合成速度限制在 maxSpeed 以内。
 */
export function getAutoPanVelocity(
  pointer: { x: number; y: number },
  bounds: { width: number; height: number },
  maxSpeed: number,
  edgeThreshold = AUTO_PAN_EDGE_THRESHOLD,
): AutoPanVelocity {
  if (!Number.isFinite(maxSpeed) || maxSpeed <= 0) return { x: 0, y: 0 };
  let x = axisVelocity(pointer.x, bounds.width, edgeThreshold, maxSpeed);
  let y = axisVelocity(pointer.y, bounds.height, edgeThreshold, maxSpeed);
  const magnitude = Math.hypot(x, y);
  if (magnitude > maxSpeed) {
    const scale = maxSpeed / magnitude;
    x *= scale;
    y *= scale;
  }
  return { x, y };
}

/** 仅控制速度：未配置或非法值（非正数、非有限值）回退默认速度；开启/关闭由 autoPanOnNodeMove 决定 */
export function resolveAutoPanSpeed(speed: number | undefined): number {
  return typeof speed === "number" && Number.isFinite(speed) && speed > 0
    ? speed
    : DEFAULT_AUTO_PAN_SPEED;
}
