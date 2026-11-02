"use client";
import { useQuery } from "@tanstack/react-query";
import { notFound, useParams } from "next/navigation";

import { mapOverviewQueryOptions } from "@/api/maps";
import { mapKeyFromSlug } from "@/v2/assets/registry";
import { MapScene } from "@/v2/scenes/maps/MapScene";
import { AccountLinks } from "@/v2/shell/AccountLinks";
import { SiteFooter, SiteHeader } from "@/v2/shell/SiteHeader";
import { V2Search } from "@/v2/shell/V2Search";

function MapOverview({ mapKey }: { mapKey: string }) {
  const overview = useQuery(mapOverviewQueryOptions(mapKey));
  return <MapScene mapKey={mapKey} overview={overview.isError ? null : overview.data} />;
}

export default function V2MapPage() {
  const params = useParams<{ map: string }>();
  const mapKey = mapKeyFromSlug(decodeURIComponent(params.map ?? ""));
  if (!mapKey) notFound();
  return (
    <>
      <SiteHeader homeHref="/" center={<V2Search />} utility={<AccountLinks />} />
      <main id="main-content">
        <MapOverview mapKey={mapKey} />
      </main>
      <SiteFooter />
    </>
  );
}
