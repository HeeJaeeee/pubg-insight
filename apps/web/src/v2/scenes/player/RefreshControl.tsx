"use client";

import { useTranslations } from "@/i18n/useTranslations";



import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";

import { playerRefreshQueryOptions, requestPlayerRefresh } from "@/api/product";
import { productQueryKeys } from "@/api/queryKeys";
import styles from "@/v2/scenes/player/refresh.module.css";

/** Poll the refreshed data for at most this long after a refresh was queued. */
const REFRESH_WATCH_MS = 60_000;
const REFRESH_POLL_MS = 4_000;

function ago(iso: string | null | undefined, now: number, translate: ReturnType<typeof useTranslations>): string | null {
  if (!iso) return null;
  const t = new Date(iso).getTime();
  if (Number.isNaN(t)) return null;
  const s = Math.max(0, Math.round((now - t) / 1000));
  if (s < 60) return translate("방금 전");
  if (s < 3600) return translate("{v0}분 전", { v0: Math.floor(s / 60) });
  if (s < 86_400) return translate("{v0}시간 전", { v0: Math.floor(s / 3600) });
  return translate("{v0}일 전", { v0: Math.floor(s / 86_400) });
}

export interface RefreshControlProps {
  platform: string;
  playerName: string;
  /** Player summary `updated_at` (last discovery), shown as "최근 갱신". */
  updatedAt: string | null | undefined;
}

/**
 * "전적 갱신": asks the server to re-read this player from the PUBG API. The server keeps one
 * cooldown per player for every user; this control only mirrors it (countdown) and then
 * watches the stored data until the refreshed values arrive.
 */
export function RefreshControl({ platform, playerName, updatedAt }: RefreshControlProps) {
    const t = useTranslations();
  const queryClient = useQueryClient();
  const status = useQuery(playerRefreshQueryOptions(platform, playerName));
  const [availableAt, setAvailableAt] = useState<number | null>(null);
  const [watchUntil, setWatchUntil] = useState<number | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const baseline = useRef<string | null | undefined>(undefined);

  useEffect(() => {
    if (status.data) setAvailableAt(Date.now() + status.data.retry_after_seconds * 1000);
  }, [status.data]);

  const remaining = availableAt ? Math.max(0, Math.ceil((availableAt - now) / 1000)) : 0;
  const watching = watchUntil !== null && now < watchUntil;

  // 1 s clock only while something is counting down
  useEffect(() => {
    if (!remaining && !watching) return;
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [remaining, watching]);

  // after a queued refresh: re-read the stored data until the player's updated_at moves
  useEffect(() => {
    if (!watching) return;
    if (baseline.current !== undefined && updatedAt && updatedAt !== baseline.current) {
      void queryClient.invalidateQueries({ queryKey: productQueryKeys.player(platform, playerName) });
      setWatchUntil(null);
      setMessage(t("최신 전적으로 갱신했습니다."));
      return;
    }
    const id = window.setInterval(() => {
      void queryClient.invalidateQueries({ queryKey: productQueryKeys.player(platform, playerName) });
    }, REFRESH_POLL_MS);
    return () => window.clearInterval(id);
  }, [watching, updatedAt, platform, playerName, queryClient]);

  useEffect(() => {
    if (watchUntil !== null && now >= watchUntil) {
      setWatchUntil(null);
      setMessage(t("갱신 요청을 처리하고 있습니다. 잠시 후 새로고침하면 반영됩니다."));
    }
  }, [now, watchUntil]);

  const refresh = useMutation({
    mutationFn: () => requestPlayerRefresh(platform, playerName),
    onSuccess: (res) => {
      setAvailableAt(Date.now() + res.retry_after_seconds * 1000);
      setNow(Date.now());
      if (res.status === "queued") {
        baseline.current = updatedAt;
        setWatchUntil(Date.now() + REFRESH_WATCH_MS);
        setMessage(t("최신 전적을 불러오는 중입니다."));
      } else {
        setMessage(t("다른 사용자가 방금 갱신했습니다. 잠시 후 다시 시도할 수 있습니다."));
      }
    },
    onError: () => setMessage(t("지금은 갱신할 수 없습니다. 잠시 후 다시 시도하세요.")),
  });

  const busy = refresh.isPending || watching;
  const label = busy ? t("갱신 중…") : remaining ? t("{v0}초 후 갱신 가능", { v0: remaining }) : t("전적 갱신");
  const last = ago(updatedAt, now, t);

  return (
    <div className={styles.root}>
      <button
        type="button"
        className={styles.button}
        onClick={() => refresh.mutate()}
        disabled={busy || remaining > 0 || status.isError}
        aria-describedby={`refresh-note-${playerName}`}
        data-busy={busy || undefined}
      >
        <span className={styles.icon} aria-hidden="true" />
        {label}
      </button>
      <span id={`refresh-note-${playerName}`} className={styles.note} aria-live="polite">
        {message ?? (last ? t("최근 갱신 {v0}", { v0: last }) : "")}
      </span>
    </div>
  );
}
