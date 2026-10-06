"use client";
import { NoticeAdmin } from "@/v2/scenes/notices/NoticeAdmin";
import { AccountLinks } from "@/v2/shell/AccountLinks";
import { SiteFooter, SiteHeader } from "@/v2/shell/SiteHeader";
import { V2Search } from "@/v2/shell/V2Search";
export default function V2AdminNoticesPage() {
  return (
    <>
      <SiteHeader homeHref="/v2" center={<V2Search />} utility={<AccountLinks />} />
      <main id="main-content">
        <NoticeAdmin />
      </main>
      <SiteFooter />
    </>
  );
}
