import type { ReactNode } from "react";

import { AdminShell } from "@/v2/scenes/admin/AdminShell";

export default function AdminLayout({ children }: { children: ReactNode }) {
  return <AdminShell>{children}</AdminShell>;
}
