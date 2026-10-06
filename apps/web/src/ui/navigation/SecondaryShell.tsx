import type { ReactNode } from "react";

import { AppShell } from "@/ui/navigation/AppShell";
import styles from "@/ui/navigation/navigation.module.css";

export type SecondaryShellLayout = "account" | "auth";

export interface SecondaryShellProps {
  children: ReactNode;
  layout: SecondaryShellLayout;
  utility?: ReactNode;
}

export function SecondaryShell({
  children,
  layout,
  utility,
}: SecondaryShellProps) {
  const layoutClass =
    layout === "account"
      ? styles.secondaryMainAccount
      : styles.secondaryMainAuth;

  return (
    <AppShell utility={utility}>
      <main
        id="main-content"
        tabIndex={-1}
        className={[styles.secondaryMain, layoutClass].join(" ")}
        data-p23-layout={layout}
      >
        {children}
      </main>
    </AppShell>
  );
}

SecondaryShell.displayName = "SecondaryShell";
