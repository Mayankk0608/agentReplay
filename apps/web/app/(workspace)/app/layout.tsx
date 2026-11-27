import type { Metadata } from "next";
import type { ReactNode } from "react";
import { WorkspaceShell } from "./workspace-shell";
import "./workspace.css";

export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

export default function WorkspaceLayout({ children }: { children: ReactNode }) {
  return <WorkspaceShell>{children}</WorkspaceShell>;
}
