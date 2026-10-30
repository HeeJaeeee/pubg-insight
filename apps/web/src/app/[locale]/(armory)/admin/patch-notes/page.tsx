"use client";
import { PatchNoteAdmin } from "@/v2/scenes/patchnotes/PatchNoteAdmin";
import { AccountLinks } from "@/v2/shell/AccountLinks";
import { SiteFooter, SiteHeader } from "@/v2/shell/SiteHeader";
import { V2Search } from "@/v2/shell/V2Search";
export default function V2AdminPatchNotesPage() {
  return (
    <>
      <SiteHeader homeHref="/" center={<V2Search />} utility={<AccountLinks />} />
      <main id="main-content">
        <PatchNoteAdmin />
      </main>
      <SiteFooter />
    </>
  );
}
