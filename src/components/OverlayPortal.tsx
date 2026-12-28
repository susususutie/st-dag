import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import { createPortal } from "react-dom";
import useConfig from "../hooks/useConfig.ts";

export interface OverlayPortalProps {
  children?: ReactNode;
}

/** 把内容挂到画布覆盖层：不随画布平移/缩放。 */
export default function OverlayPortal({ children }: OverlayPortalProps) {
  const { domNode } = useConfig();
  const [target, setTarget] = useState<HTMLElement | null>(null);

  useEffect(() => {
    setTarget(domNode?.querySelector<HTMLElement>("[data-st-overlay-portal]") ?? null);
  }, [domNode]);

  return target ? createPortal(children, target) : null;
}
