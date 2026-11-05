"use client";
import { useQuery } from "@tanstack/react-query";
import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { patchNotesQueryOptions } from "@/api/patchNotes";
import { PatchNotesScene } from "@/v2/scenes/patchnotes/PatchNotesScene";
import { AccountLinks } from "@/v2/shell/AccountLinks";
import { SiteFooter, SiteHeader } from "@/v2/shell/SiteHeader";
import { V2Search } from "@/v2/shell/V2Search";
function PatchNotes() {
  const search = useSearchParams();
  const notes = useQuery(patchNotesQueryOptions());
  return <PatchNotesScene notes={notes.isError ? null : notes.data?.items} openId={search.get("id")} />;
}
export default function V2PatchNotesPage() {
  return (
    <>
      <SiteHeader homeHref="/" center={<V2Search />} utility={<AccountLinks />} />
      <main id="main-content">
        <Suspense fallback={null}>
          <PatchNotes />
        </Suspense>
      </main>
      <SiteFooter />
    </>
  );
}
