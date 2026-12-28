import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import { createPortal } from "react-dom";
import useConfig from "../hooks/useConfig.ts";

export interface ViewportPortalProps {
  children?: ReactNode;
}

/** 把内容挂到画布视口层：随画布平移/缩放。 */
export default function ViewportPortal({ children }: ViewportPortalProps) {
  const { domNode } = useConfig();
  const [target, setTarget] = useState<HTMLElement | null>(null);

  useEffect(() => {
    setTarget(domNode?.querySelector<HTMLElement>("[data-st-viewport-portal]") ?? null);
  }, [domNode]);

  return target ? createPortal(children, target) : null;
}
