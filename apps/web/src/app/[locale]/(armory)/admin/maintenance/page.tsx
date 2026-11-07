"use client";

import { MaintenanceAdmin } from "@/v2/scenes/admin/MaintenanceAdmin";
import { AccountLinks } from "@/v2/shell/AccountLinks";
import { SiteFooter, SiteHeader } from "@/v2/shell/SiteHeader";
import { V2Search } from "@/v2/shell/V2Search";

export default function V2AdminMaintenancePage() {
  return (
    <>
      <SiteHeader homeHref="/" center={<V2Search />} utility={<AccountLinks />} />
      <main id="main-content">
        <MaintenanceAdmin />
      </main>
      <SiteFooter />
    </>
  );
}
