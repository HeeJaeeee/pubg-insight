import type { Metadata } from "next";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";

import { V2Root } from "@/v2/foundation/V2Root";

export const metadata: Metadata = {
  title: "PUBG Insight v2 Lab",
  robots: { index: false, follow: false },
};

/**
 * v2 design lab (ADR 0003 §3): fixture-driven scenes for screenshot approval.
 * Never reachable in production unless explicitly enabled with PUBG_INSIGHT_LAB=1.
 */
export default function LabLayout({ children }: { children: ReactNode }) {
  if (process.env.NODE_ENV === "production" && process.env.PUBG_INSIGHT_LAB !== "1") {
    notFound();
  }
  return <V2Root>{children}</V2Root>;
}
