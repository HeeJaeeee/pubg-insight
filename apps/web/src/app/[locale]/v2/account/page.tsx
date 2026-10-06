"use client";

import { AccountScene } from "@/v2/scenes/account/AccountScene";
import { AccountLinks } from "@/v2/shell/AccountLinks";
import { SiteFooter, SiteHeader } from "@/v2/shell/SiteHeader";
import { V2Search } from "@/v2/shell/V2Search";

export default function V2AccountPage() {
  return (
    <>
      <SiteHeader homeHref="/v2" center={<V2Search />} utility={<AccountLinks />} />
      <main id="main-content">
        <AccountScene />
      </main>
      <SiteFooter />
    </>
  );
}
