"use client";

import { useTranslations } from "@/i18n/useTranslations";



import { useQuery } from "@tanstack/react-query";
import { Link } from "@/i18n/navigation";
import { useParams, useSearchParams } from "next/navigation";

import { useState } from "react";
import { useLocale } from "next-intl";

import {
  matchCombatQueryOptions,
  matchDetailQueryOptions,
  matchReplayQueryOptions,
  playerQueryOptions,
} from "@/api/product";
import { ogImagePath, playerPath } from "@/v2/data/paths";
import { Button, buttonClassName } from "@/v2/foundation/primitives";
import { MatchScene } from "@/v2/scenes/match/MatchScene";
import { AccountLinks } from "@/v2/shell/AccountLinks";
import { SiteFooter, SiteHeader } from "@/v2/shell/SiteHeader";
import { ShareActions } from "@/v2/shell/ShareActions";
import { V2Search } from "@/v2/shell/V2Search";

export default function V2MatchPage() {
    const t = useTranslations();
  const locale = useLocale();
  const params = useParams<{ platform: string; playerName: string; matchId: string }>();
  const platform = params?.platform ?? "steam";
  const playerName = decodeURIComponent(params?.playerName ?? "");
  const matchId = decodeURIComponent(params?.matchId ?? "");
  const player = useQuery(playerQueryOptions(platform, playerName));
  const match = useQuery(matchDetailQueryOptions(platform, matchId));
  const accountId = player.data?.account_id ?? null;
  const combat = useQuery({ ...matchCombatQueryOptions(platform, matchId, accountId), enabled: Boolean(accountId) });
  const [wantReplay, setWantReplay] = useState(false);
  const replay = useQuery({ ...matchReplayQueryOptions(platform, matchId, accountId), enabled: wantReplay });
  // Opened from detail mode → back and "LOADOUT →" return to detail mode.
  const fromDetail = useSearchParams().get("view") === "detail";
  const base = playerPath(platform, playerName);
  const back = fromDetail ? `${base}?view=detail` : base;

  return (
    <>
      <SiteHeader homeHref="/" center={<V2Search platform={platform} />} utility={<AccountLinks />} />
      <main id="main-content">
        {match.data ? (
          <MatchScene
            match={match.data}
            accountId={player.data?.account_id ?? null}
            playerName={player.data?.player_name ?? playerName}
            backHref={back}
            weaponHref={(w) => `${base}?${fromDetail ? "view=detail&" : ""}weapon=${encodeURIComponent(w)}#loadout`}
            combat={combat.isError ? null : combat.data}
            replay={replay.isError ? null : replay.data}
            onRequestReplay={() => setWantReplay(true)}
            actions={<ShareActions imageHref={ogImagePath("match", { platform, name: player.data?.player_name ?? playerName, match: matchId, locale })} />}
          />
        ) : match.isError && (match.error as { status?: number } | null)?.status === 404 ? (
          <div style={{ padding: "96px var(--v2-gutter)", display: "grid", gap: 16 }}>
            <p role="alert" style={{ margin: 0 }}>
              {t("경기를 찾을 수 없습니다. 주소를 확인하세요.")}</p>
            <div>
              <Link href={back} className={buttonClassName()}>
                {t("선수 페이지로")}
              </Link>
            </div>
          </div>
        ) : match.isError ? (
          <div style={{ padding: "96px var(--v2-gutter)", display: "grid", gap: 16 }}>
            <p role="alert" style={{ margin: 0 }}>
              {t("경기 기록을 불러오지 못했습니다.")}</p>
            <div>
              <Button variant="primary" onClick={() => match.refetch()}>
                {t("다시 시도")}</Button>
            </div>
          </div>
        ) : (
          <p aria-busy="true" style={{ padding: "96px var(--v2-gutter)", margin: 0, color: "var(--v2-ink-3)" }}>
            {t("경기 기록을 불러오는 중…")}</p>
        )}
      </main>
      <SiteFooter />
    </>
  );
}
