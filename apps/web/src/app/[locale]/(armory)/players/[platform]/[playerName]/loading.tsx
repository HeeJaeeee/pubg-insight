"use client";

import { useParams } from "next/navigation";

import { PlayerLoading } from "@/v2/scenes/player/PlayerLoading";
import { AccountLinks } from "@/v2/shell/AccountLinks";
import { SiteHeader } from "@/v2/shell/SiteHeader";
import { V2Search } from "@/v2/shell/V2Search";

const STEPS = ["플레이어", "이번 시즌", "랭크", "통산 기록", "최근 경기", "경기 분석", "무기 분석", "파츠 분석", "세부 통계"].map((label) => ({ label, done: false }));

/** Shown the moment a player link is clicked (and prefetched), while the server renders the page. */
export default function PlayerRouteLoading() {
  const params = useParams<{ platform: string; playerName: string }>();
  const platform = params?.platform ?? "steam";
  return (
    <>
      <SiteHeader homeHref="/" center={<V2Search platform={platform} />} utility={<AccountLinks />} />
      <main id="main-content">
        <PlayerLoading playerName={decodeURIComponent(params?.playerName ?? "")} platform={platform} steps={STEPS} />
      </main>
    </>
  );
}
