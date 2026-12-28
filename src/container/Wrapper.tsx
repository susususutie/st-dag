import { useContext } from "react";
import type { ReactNode } from "react";
import ConfigContext from "../contexts/ConfigContext.ts";
import type { StDagProps } from "../types/canvas.ts";
import StDagProvider from "./StDagProvider.tsx";

export interface WrapperProps {
  children?: ReactNode;
  uid: string;
  initialProps: StDagProps;
}

/** 按需包裹 StDagProvider：已处于 Provider 内时直接透传 children */
export default function Wrapper({ children, uid, initialProps }: WrapperProps) {
  const wrapped = useContext(ConfigContext) !== undefined;
  if (wrapped) return <>{children}</>;
  return (
    <StDagProvider initialProps={initialProps} uid={uid} initialSeeded>
      {children}
    </StDagProvider>
  );
}
