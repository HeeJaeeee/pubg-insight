"use client";

import { UserAdmin } from "@/v2/scenes/admin/UserAdmin";
import { AccountLinks } from "@/v2/shell/AccountLinks";
import { SiteFooter, SiteHeader } from "@/v2/shell/SiteHeader";
import { V2Search } from "@/v2/shell/V2Search";

export default function V2AdminUsersPage() {
  return (
    <>
      <SiteHeader homeHref="/v2" center={<V2Search />} utility={<AccountLinks />} />
      <main id="main-content">
        <UserAdmin />
      </main>
      <SiteFooter />
    </>
  );
}
