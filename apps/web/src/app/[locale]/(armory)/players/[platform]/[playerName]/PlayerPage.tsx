"use client";
import { useTranslations } from "@/i18n/useTranslations";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocale } from "next-intl";
import { useParams, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";

import { BusyScreen } from "@/v2/scenes/system/BusyScreen";
import { SystemScreen, systemStyles } from "@/v2/scenes/system/SystemScreen";
import { useLoginGate } from "@/v2/shell/useLoginGate";
import { busyCause, isBusyError, matchCombatQueryOptions, playerSummaryInFlight, recentMatchesQueryOptions, type RecentMatchesMode } from "@/api/product";
import { patchNotesQueryOptions } from "@/api/patchNotes";
import { productQueryKeys } from "@/api/queryKeys";
import { syncStatusOf } from "@/v2/data/syncStatus";
import { ANALYSIS_MAX_WAIT_MS, ANALYSIS_STALL_MS, ETA_FORCE_AFTER_MS, estimateRemainingSeconds, evaluateLoadGate, fallbackRemainingSeconds, nextEtaDeadline, observedSecondsPerMatch, partialRevealReady, revealEtaSeconds, revealTarget, type EtaDeadline, type EtaSample } from "@/v2/data/loadGate";
import { comparePath, leaderboardPath, matchPath, ogImagePath, V2_ROUTES } from "@/v2/data/paths";
import { usePlayerAccount, usePlayerData } from "@/v2/data/usePlayerData";
import { Button } from "@/v2/foundation/primitives";
import { PlayerExperience, type PlayerView } from "@/v2/scenes/player/PlayerExperience";
import { PlayerLoading } from "@/v2/scenes/player/PlayerLoading";
import { PatchBadge } from "@/v2/scenes/patchnotes/PatchNotesScene";
import { RefreshControl } from "@/v2/scenes/player/RefreshControl";
import { AccountLinks } from "@/v2/shell/AccountLinks";
import { CompareLauncher } from "@/v2/shell/CompareLauncher";
import { ShareActions } from "@/v2/shell/ShareActions";
import { SiteFooter, SiteHeader, ViewToggle } from "@/v2/shell/SiteHeader";
import { V2Search } from "@/v2/shell/V2Search";
import { Link, usePathname, useRouter } from "@/i18n/navigation";

/**
 * First-load gate (see v2/data/loadGate, ADR 0013): the page opens when every opening section has its
 * final answer and the server has analysed the newest matches; the rest keep arriving in place.
 * While analysis runs, the loading screen shows progress and an estimated completion time. Once
 * shown, the page never falls back to the loading screen (refetches update in place).
 */
/**
 * Once a player page has been opened in this tab (complete, or by choosing "분석된 전적 먼저 보기"),
 * coming back to it (back button, detail view, match page) never shows the loading gate again;
 * the page opens from cached data and keeps updating in place.
 */
const REVEALED_KEY = (platform: string, playerName: string) => `v2:player-opened:${platform}:${playerName.toLowerCase()}`;
function readRevealed(key: string): boolean {
  try {
    return typeof window !== "undefined" && window.sessionStorage.getItem(key) === "1";
  } catch {
    return false;
  }
}
function writeRevealed(key: string) {
  try {
    window.sessionStorage.setItem(key, "1");
  } catch {
    /* storage unavailable: the gate simply shows again next time */
  }
}

function useFirstLoadGate(data: ReturnType<typeof usePlayerData>, revealKey: string) {
  const [revealed, setRevealedState] = useState(false);
  const [remembered, setRemembered] = useState(false);
  useEffect(() => setRemembered(readRevealed(revealKey)), [revealKey]);
  const setRevealed = (value: boolean) => {
    if (value) writeRevealed(revealKey);
    setRevealedState(value);
  };
  const [startedAt] = useState(() => Date.now());
  const [now, setNow] = useState(() => Date.now());
  const [samples, setSamples] = useState<EtaSample[]>([]);

  const summary = data.player.data;
  // seen before in this tab and the core data is already here: open straight away
  const reopen = remembered && Boolean(summary) && Boolean(data.weapons.data);
  const analysisTotal = summary?.discovered_match_count ?? 0;
  const analysisReady = summary ? summary.ready_match_count + summary.partial_match_count : 0;
  const weaponsPending = data.weapons.data?.pending_match_count ?? 0;
  const inFlight = Boolean(summary) && (summary!.state === "pending" || data.refreshing || playerSummaryInFlight(summary) || weaponsPending > 0);
  const waitedOut = now - startedAt >= ANALYSIS_MAX_WAIT_MS;
  // the page opens once the newest matches are analysed; the rest keep arriving behind it
  const partial = partialRevealReady(analysisReady, analysisTotal, weaponsPending);
  const target = revealTarget(analysisTotal);

  // A failed background poll keeps the last good answer: only a query with nothing to show counts as failed
  // (otherwise "일부 기록을 불러오지 못했습니다" flashes for one poll, then the next poll succeeds).
  const soft = (q: { isFetched: boolean; isError: boolean; data?: unknown }) => ({ isFetched: q.isFetched, isError: q.isError && !q.data });
  const gate = evaluateLoadGate({
    player: { ...soft(data.player), hasData: Boolean(summary) },
    season: soft(data.season),
    ranked: soft(data.ranked),
    lifetime: soft(data.lifetime),
    matches: soft(data.matches),
    weapons: { ...soft(data.weapons), hasData: Boolean(data.weapons.data) },
    attachments: data.attachmentsStatus,
    analysis: summary ? { ready: analysisReady, total: analysisTotal, inFlight, partial } : null,
    analysisWaitedOut: waitedOut,
  });

  // progress samples for the ETA (only when the ready count moves)
  useEffect(() => {
    if (!summary || revealed) return;
    setSamples((prev) => (prev.length && prev[prev.length - 1]!.ready === analysisReady ? prev : [...prev.slice(-19), { at: Date.now(), ready: analysisReady }]));
  }, [summary, analysisReady, revealed]);
  // a 1 s clock while the loading screen is up (ETA countdown + wait deadline)
  useEffect(() => {
    if (revealed) return;
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [revealed]);
  useEffect(() => {
    if (gate.status === "ready" && !revealed) setRevealed(true);
  }, [gate.status, revealed]);

  // Server estimate first (measured job time x queue + PUBG request-slot wait); the observed-progress
  // estimate only covers older API builds. The countdown never jumps back up without progress.
  // Progress = analysed matches + finished sections: any of them lets the countdown move later.
  const doneSteps = gate.steps.filter((s) => s.done).length;
  const [peakWeaponsPending, setPeakWeaponsPending] = useState(0);
  useEffect(() => setPeakWeaponsPending((p) => Math.max(p, weaponsPending)), [weaponsPending]);
  const progress = analysisReady + doneSteps + Math.max(0, peakWeaponsPending - weaponsPending);
  // stall: no progress (analysed matches, pending weapon matches) for ANALYSIS_STALL_MS
  const progressKey = `${analysisReady}|${weaponsPending}|${analysisTotal}`;
  const [progressAt, setProgressAt] = useState(() => Date.now());
  useEffect(() => setProgressAt(Date.now()), [progressKey]);
  const [stepProgressAt, setStepProgressAt] = useState(startedAt);
  useEffect(() => setStepProgressAt(Date.now()), [progress, weaponsPending]);

  const perMatch = observedSecondsPerMatch(samples);
  const rawServerEta = inFlight ? (summary?.analysis_eta_seconds ?? null) : null;
  const serverEta = rawServerEta == null ? null : revealEtaSeconds(rawServerEta, analysisReady, analysisTotal, perMatch);
  const lastSample = samples[samples.length - 1];
  const rawClientEta = inFlight ? estimateRemainingSeconds(samples, analysisTotal) : null;
  const clientEta = rawClientEta == null ? null : revealEtaSeconds(rawClientEta, analysisReady, analysisTotal, perMatch);
  // Nothing estimated (e.g. waiting on weapon / parts analysis, or the first answer is slow):
  // a generous estimate from what is left, so a time is always on screen after ETA_FORCE_AFTER_MS.
  const fallbackEta = fallbackRemainingSeconds({
    remainingSteps: gate.steps.length - doneSteps,
    analysisRemaining: Math.max(0, target - analysisReady),
    weaponsPending,
  });
  const estimate =
    serverEta != null
      ? { seconds: serverEta, at: data.player.dataUpdatedAt || now, ready: progress }
      : clientEta != null && lastSample
        ? { seconds: clientEta, at: lastSample.at, ready: progress }
        : { seconds: fallbackEta, at: stepProgressAt, ready: progress };
  const [deadline, setDeadline] = useState<EtaDeadline | null>(null);
  const estimateKey = `${estimate.at}:${estimate.seconds}:${estimate.ready}`;
  useEffect(() => {
    if (revealed) return;
    setDeadline((prev) => nextEtaDeadline(prev, estimate));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- keyed by the estimate's values
  }, [estimateKey, revealed]);
  const waiting = gate.status === "loading" && !revealed && !reopen;
  const showEta = waiting && (inFlight || now - startedAt >= ETA_FORCE_AFTER_MS);
  // 0 = the estimate ran out while work remains (shown as "마무리하는 중", never a frozen "1초")
  const etaSeconds = !showEta || !deadline ? null : Math.max(0, Math.ceil((deadline.deadline - now) / 1000));

  const stalled = inFlight && !revealed && !reopen && now - progressAt >= ANALYSIS_STALL_MS;

  const revealedNow = revealed || reopen || gate.status === "ready";
  return {
    ready: revealedNow,
    failed: gate.status === "failed" ? gate.failed : [],
    steps: gate.steps,
    analysis: showEta ? { ready: Math.min(analysisReady, target), total: target, etaSeconds } : null,
    // after the page opened early: how far the rest of the recent matches are
    analysisProgress: revealedNow && inFlight && analysisReady < analysisTotal ? { ready: analysisReady, total: analysisTotal } : null,
    stalled,
    keepWaiting: () => {
      setProgressAt(Date.now());
      setStepProgressAt(Date.now());
      setDeadline(null);
      void data.player.refetch();
      void data.weapons.refetch();
    },
    reveal: () => setRevealed(true),
  };
}
/** The player's first answer is unusually slow (normal first lookups answer in a few seconds). */
const SLOW_FIRST_ANSWER_MS = 8_000;
function useSlowFirstAnswer(waiting: boolean): boolean {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    if (!waiting) {
      setSlow(false);
      return;
    }
    const id = window.setTimeout(() => setSlow(true), SLOW_FIRST_ANSWER_MS);
    return () => window.clearTimeout(id);
  }, [waiting]);
  return slow;
}

type ApiError = { status?: number; detail?: { code?: string; message?: string; retry_after?: number }; message?: string };

function errorCopy(err: unknown): string {
  const e = err as ApiError | null;
  const code = e?.detail?.code;
  if (code === "PLAYER_PRIVACY_PROTECTED") return "이 플레이어는 PUBG 개인정보 보호 설정으로 전적이 공개되지 않습니다.";
  if (code === "PLAYER_NOT_FOUND" || e?.status === 404) return "플레이어를 찾을 수 없습니다. 플랫폼과 닉네임을 확인하세요.";
  if (code === "RATE_LIMITED" || e?.status === 429) {
    const wait = e?.detail?.retry_after;
    return `요청이 많습니다.${wait ? ` ${Math.ceil(wait)}초 뒤에` : " 잠시 뒤에"} 다시 시도하세요.`;
  }
  return "전적을 불러오지 못했습니다. 잠시 뒤 다시 시도하세요.";
}

export default function V2PlayerPage() {
    const t = useTranslations();
  const locale = useLocale();
  const params = useParams<{ platform: string; playerName: string }>();
  const search = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const platform = params?.platform ?? "steam";
  const playerName = decodeURIComponent(params?.playerName ?? "");
  const view: PlayerView = search.get("view") === "detail" ? "detail" : "scene";

  const data = usePlayerData(platform, playerName, search.get("weapon"));
  // per-match combat analysis (detail mode): local state, so picking a match never moves the page
  const [combatMatchId, setCombatMatchId] = useState<string | null>(null);
  const selectedCombatMatch = combatMatchId ?? data.matches.data?.matches?.[0]?.match_id ?? null;
  const accountId = data.player.data?.account_id ?? null;
  const matchCombat = useQuery({
    ...matchCombatQueryOptions(platform, selectedCombatMatch ?? "", accountId),
    enabled: Boolean(selectedCombatMatch && accountId),
  });
  const { requireLogin } = useLoginGate();
  const account = usePlayerAccount(platform, playerName, data.player.data?.account_id ?? undefined);
  // per-mode recent form: the selected mode card's newest 32 from the server's stored history
  const [formMode, setFormMode] = useState<RecentMatchesMode | null>(null);
  const patchNotes = useQuery(patchNotesQueryOptions());
  const modeMatches = useQuery({
    ...recentMatchesQueryOptions(platform, playerName, formMode),
    enabled: Boolean(formMode && data.player.data),
  });

  const gate = useFirstLoadGate(data, REVEALED_KEY(platform, playerName));
  const slow = useSlowFirstAnswer(!data.player.data && !data.player.isError);
  // successful-fetch counts decide whether a still-collecting section has stopped polling
  const queryClient = useQueryClient();
  const fetches = (key: readonly unknown[]) => queryClient.getQueryState(key)?.dataUpdateCount ?? 0;
  const syncQuery = <T,>(q: { data: T | undefined; isError: boolean }, key: readonly unknown[]) => ({ data: q.data, isError: q.isError, dataUpdateCount: fetches(key) });
  const sync = syncStatusOf({
    player: syncQuery(data.player, productQueryKeys.player(platform, playerName)),
    matches: syncQuery(data.matches, productQueryKeys.matches(platform, playerName)),
    weapons: syncQuery(data.weapons, productQueryKeys.weapons(platform, playerName)),
    modeHistory: formMode ? syncQuery(modeMatches, recentMatchesQueryOptions(platform, playerName, formMode).queryKey) : null,
  });

  const href = (patch: Record<string, string | null>) => {
    const next = new URLSearchParams(search.toString());
    for (const [k, v] of Object.entries(patch)) (v == null ? next.delete(k) : next.set(k, v));
    const q = next.toString();
    return q ? `${pathname}?${q}` : pathname;
  };

  const header = (
    <SiteHeader
      homeHref="/"
      center={<V2Search platform={platform} />}
      utility={
        <>
          <ViewToggle view={view} sceneHref={href({ view: null })} detailHref={href({ view: "detail" })} />
          <AccountLinks />
        </>
      }
    />
  );

  if (data.player.isError && isBusyError(data.player.error)) {
    return (
      <>
        {header}
        <main id="main-content">
          <BusyScreen cause={busyCause(data.player.error)} onRetry={() => void data.player.refetch()} />
        </main>
        <SiteFooter />
      </>
    );
  }

  if (data.player.isError || (!data.player.isLoading && !data.player.data)) {
    const code = (data.player.error as ApiError | null)?.detail?.code;
    const status = (data.player.error as ApiError | null)?.status;
    // a private or unknown player never changes by retrying; offer ways onward instead
    const final = code === "PLAYER_PRIVACY_PROTECTED" || code === "PLAYER_NOT_FOUND" || status === 404;
    return (
      <>
        {header}
        <main id="main-content">
          <SystemScreen
            code={code === "PLAYER_PRIVACY_PROTECTED" ? "Private" : final ? "404" : "Error"}
            title={playerName}
            body={t(errorCopy(data.player.error))}
            actions={
              <>
                {final ? null : (
                  <button type="button" className={systemStyles.primary} onClick={() => data.player.refetch()}>
                    {t("다시 시도")}</button>
                )}
                <Link href={leaderboardPath("pc-as")} className={final ? systemStyles.primary : systemStyles.secondary}>
                  {t("랭킹 보기")}</Link>
                <Link href="/" className={systemStyles.secondary}>
                  {t("홈으로")}</Link>
              </>
            }
          />
        </main>
        <SiteFooter />
      </>
    );
  }

  if (!data.player.data || !gate.ready) {
    return (
      <>
        {header}
        <main id="main-content">
          <PlayerLoading
            playerName={data.player.data?.player_name || playerName}
            platform={platform}
            steps={gate.steps}
            analysis={gate.analysis}
            failed={gate.failed}
            onRetry={() => {
              for (const q of [data.player, data.season, data.ranked, data.lifetime, data.matches, data.weapons, data.attachments]) {
                if (q.isError) void q.refetch();
              }
            }}
            onShowAvailable={gate.reveal}
            slow={slow}
            stalled={gate.stalled}
            onKeepWaiting={gate.keepWaiting}
          />
        </main>
      </>
    );
  }

  return (
    <>
      {header}
      <main id="main-content">
        <PlayerExperience
          player={data.player.data}
          season={data.season.data}
          ranked={data.ranked.data}
          rankFailed={data.ranked.isError && !data.ranked.data}
          lifetime={data.lifetime.data}
          matches={data.matches.data}
          weapons={data.weapons.data}
          attachmentsFor={data.attachmentsFor}
          combat={data.combat}
          mastery={data.mastery}
          modeHistory={{ request: setFormMode, data: formMode && !modeMatches.isError ? modeMatches.data : null }}
          sync={sync}
          analysisProgress={gate.analysisProgress}
          combatMatch={{
            selectedId: selectedCombatMatch,
            onSelect: setCombatMatchId,
            data: matchCombat.isError ? null : matchCombat.data,
          }}
          view={view}
          selectedWeaponId={data.weaponId}
          onSelectWeapon={(id) => router.replace(href({ weapon: id }), { scroll: false })}
          weaponBadge={(weaponId) => (
            <PatchBadge weaponId={weaponId} notes={patchNotes.data?.items} href={(id) => `${V2_ROUTES.patchNotes}?id=${encodeURIComponent(id)}`} />
          )}
          matchHref={(id) => `${matchPath(platform, playerName, id)}${view === "detail" ? "?view=detail" : ""}`}
          actions={
            <>
              <RefreshControl platform={platform} playerName={data.player.data.player_name || playerName} updatedAt={data.player.data.updated_at} />
              <CompareLauncher self={{ platform, playerName: data.player.data.player_name || playerName }} compareHref={comparePath} />
              <ShareActions imageHref={ogImagePath("parts", { platform, name: data.player.data.player_name || playerName, weapon: data.weaponId, locale })} />
              <Button variant="ghost" aria-pressed={account.isAuthenticated && account.isFavorite} onClick={() => requireLogin(() => account.toggleFavorite.mutate())} disabled={account.toggleFavorite.isPending}>
                {account.isAuthenticated && account.isFavorite ? t("★ 즐겨찾기됨") : t('☆ 즐겨찾기')}
              </Button>
            </>
          }
        />
      </main>
      <SiteFooter />
    </>
  );
}
