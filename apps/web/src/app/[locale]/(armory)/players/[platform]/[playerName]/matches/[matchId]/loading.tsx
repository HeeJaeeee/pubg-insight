"use client";

import { useParams } from "next/navigation";

import { useTranslations } from "@/i18n/useTranslations";
import { AccountLinks } from "@/v2/shell/AccountLinks";
import { SiteHeader } from "@/v2/shell/SiteHeader";
import { V2Search } from "@/v2/shell/V2Search";

/** Replaces the player route's loading shell for match pages (same wording as the page's own pending state). */
export default function MatchRouteLoading() {
  const t = useTranslations();
  const params = useParams<{ platform: string }>();
  return (
    <>
      <SiteHeader homeHref="/" center={<V2Search platform={params?.platform ?? "steam"} />} utility={<AccountLinks />} />
      <main id="main-content">
        <p aria-busy="true" style={{ padding: "96px var(--v2-gutter)", margin: 0, color: "var(--v2-ink-3)" }}>
          {t("경기 기록을 불러오는 중…")}</p>
      </main>
    </>
  );
}
