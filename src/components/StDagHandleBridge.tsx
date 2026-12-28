import { useImperativeHandle } from "react";
import type { Ref } from "react";
import useData from "../hooks/useData.ts";
import type { StDagHandle } from "../types/canvas.ts";

export interface StDagHandleBridgeProps {
  handleRef?: Ref<StDagHandle>;
}

/** 无 DOM：把 StDag 的 ref 绑定到 Provider 内创建的实例句柄 */
export default function StDagHandleBridge({ handleRef }: StDagHandleBridgeProps) {
  const { handle } = useData();
  useImperativeHandle(handleRef, () => handle, [handle]);
  return null;
}
