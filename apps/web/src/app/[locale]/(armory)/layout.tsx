import type { Metadata } from "next";
import type { ReactNode } from "react";

import { V2Root } from "@/v2/foundation/V2Root";

export const metadata: Metadata = {
  title: "PUBG Insight",
};

/**
 * v2 Armory routes on real API data (ADR 0003). This `(armory)` route group serves them
 * at the site root; the old /v2 URLs are redirected in next.config.ts.
 */
export default function V2Layout({ children }: { children: ReactNode }) {
  return <V2Root>{children}</V2Root>;
}
