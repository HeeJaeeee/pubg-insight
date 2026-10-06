"use client";
import { useQuery } from "@tanstack/react-query";
import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { noticesQueryOptions } from "@/api/notices";
import { NoticesScene } from "@/v2/scenes/notices/NoticesScene";
import { AccountLinks } from "@/v2/shell/AccountLinks";
import { SiteFooter, SiteHeader } from "@/v2/shell/SiteHeader";
import { V2Search } from "@/v2/shell/V2Search";
function Notices() {
  const search = useSearchParams();
  const notices = useQuery(noticesQueryOptions());
  return <NoticesScene notices={notices.isError ? null : notices.data?.items} openId={search.get("id")} />;
}
export default function V2NoticesPage() {
  return (
    <>
      <SiteHeader homeHref="/v2" center={<V2Search />} utility={<AccountLinks />} />
      <main id="main-content">
        <Suspense fallback={null}>
          <Notices />
        </Suspense>
      </main>
      <SiteFooter />
    </>
  );
}
