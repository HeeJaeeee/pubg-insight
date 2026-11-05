"use client";
import { useQuery } from "@tanstack/react-query";

import { weaponRankingQueryOptions } from "@/api/weapons";
import { WeaponsScene } from "@/v2/scenes/weapons/WeaponsScene";
import { AccountLinks } from "@/v2/shell/AccountLinks";
import { SiteFooter, SiteHeader } from "@/v2/shell/SiteHeader";
import { V2Search } from "@/v2/shell/V2Search";

export default function V2WeaponsPage() {
  const ranking = useQuery(weaponRankingQueryOptions());
  return (
    <>
      <SiteHeader homeHref="/" center={<V2Search />} utility={<AccountLinks />} />
      <main id="main-content">
        <WeaponsScene ranking={ranking.isError ? null : ranking.data} />
      </main>
      <SiteFooter />
    </>
  );
}
