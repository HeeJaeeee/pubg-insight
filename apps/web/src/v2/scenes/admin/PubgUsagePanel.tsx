"use client";
import { useTranslations } from "@/i18n/useTranslations";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState, type FormEvent } from "react";

import { pubgUsageQueryKeys, pubgUsageQueryOptions, setPubgLimitOverride, type PubgUsage, type PubgUsageHour } from "@/api/pubgUsage";
import { Button } from "@/v2/foundation/primitives";
import admin from "@/v2/scenes/admin/admin.module.css";
import { useLocale } from "next-intl";

const SOURCE_COPY: Record<PubgUsage["limit_source"], string> = {
  override: "관리자가 직접 설정",
  observed: "PUBG 응답에서 자동 인식",
  configured: "기본 설정값",
};

/** UTC "YYYYMMDDHH" → hour in Korea time ("14시"). */
export function kstHourLabel(bucket: string, locale = "ko"): string {
  const utc = Date.UTC(Number(bucket.slice(0, 4)), Number(bucket.slice(4, 6)) - 1, Number(bucket.slice(6, 8)), Number(bucket.slice(8, 10)));
  return locale.startsWith("ko")
    ? `${new Date(utc + 9 * 3_600_000).getUTCHours()}시`
    : new Intl.DateTimeFormat(locale, { hour: "numeric", timeZone: "Asia/Seoul" }).format(utc);
}

/** Derived figures for the panel (pure, for tests). */
export function usageFigures(u: PubgUsage) {
  const hours = u.hourly ?? [];
  const last = hours[hours.length - 1];
  const day = hours.reduce(
    (acc, h) => ({ metered: acc.metered + h.metered, downloads: acc.downloads + h.matches + h.telemetry, throttled: acc.throttled + h.throttled }),
    { metered: 0, downloads: 0, throttled: 0 },
  );
  const peak = hours.reduce((max, h) => Math.max(max, h.metered), 0);
  const windowPct = Math.min(100, Math.round((u.window_used / Math.max(1, u.limit_per_minute)) * 100));
  return {
    windowPct,
    thisHour: last?.metered ?? 0,
    thisHourDownloads: last ? last.matches + last.telemetry : 0,
    // average per minute over the busiest hour: the "reverse-estimated" demand when no quota is exposed
    peakPerMinute: Math.round((peak / 60) * 10) / 10,
    dayMetered: day.metered,
    dayDownloads: day.downloads,
    dayThrottled: day.throttled,
    hourCapacity: u.limit_per_minute * 60,
  };
}

function Bars({ hours, limit }: { hours: readonly PubgUsageHour[]; limit: number }) {
    const t = useTranslations();
  const locale = useLocale();
  const n = (v: number) => v.toLocaleString(locale);
  // scaled to the busiest hour (a raised limit would flatten every bar); the full height reads as
  // "at the hourly capacity" only when the busiest hour actually reached it
  const max = Math.max(1, Math.min(limit * 60, Math.max(...hours.map((h) => h.metered), 0) * 1.1));
  return (
    <ol className={admin.usageBars} aria-label={t('최근 24시간 시간대별 호출 수')}>
      {hours.map((h) => (
        <li key={h.hour} data-throttled={h.throttled > 0 || undefined}>
          <span className={admin.usageBar} style={{ height: `${Math.max(h.metered ? 4 : 0, Math.min(100, Math.round((h.metered / max) * 100)))}%` }} aria-hidden="true" />
          <span className="v2-sr-only">
            {kstHourLabel(h.hour, locale)} {t("{v0}회 호출", { v0: n(h.metered) })}{h.throttled ? t(", 거절 {v0}회", { v0: n(h.throttled) }) : ""}
          </span>
        </li>
      ))}
    </ol>
  );
}

/**
 * Live PUBG usage for administrators (polled every 10 s): the per-minute limit in force and where
 * it comes from, calls in the current minute, PUBG's own remaining count, hourly history, and a
 * per-minute override for when PUBG approves a raise that is not picked up automatically.
 */
export function PubgUsagePanel() {
    const locale = useLocale();
    const t = useTranslations();
  const n = (v: number) => v.toLocaleString(locale);
  const queryClient = useQueryClient();
  const usage = useQuery(pubgUsageQueryOptions({ enabled: true }));
  const [draft, setDraft] = useState("");
  const [note, setNote] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const u = usage.data;
  useEffect(() => {
    if (u && draft === "" && u.override_limit_per_minute != null) setDraft(String(u.override_limit_per_minute));
    // only seeds the field once
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [u?.override_limit_per_minute]);

  const save = useMutation({
    mutationFn: (value: number | null) => setPubgLimitOverride(value),
    onSuccess: (data, value) => {
      queryClient.setQueryData(pubgUsageQueryKeys.all, data);
      setNote({ tone: "ok", text: value == null ? t("직접 설정을 해제했습니다. 자동 인식 값으로 돌아갑니다.") : t("분당 {v0}회로 설정했습니다. 10초 안에 모든 분석 작업에 적용됩니다.", { v0: n(value) }) });
      if (value == null) setDraft("");
    },
    onError: () => setNote({ tone: "error", text: t("한도를 저장하지 못했습니다. 잠시 후 다시 시도하세요.") }),
  });

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const value = Number(draft);
    if (!Number.isInteger(value) || value < 1 || value > 100_000) {
      setNote({ tone: "error", text: t("1에서 100,000 사이의 정수를 입력하세요.") });
      return;
    }
    setNote(null);
    save.mutate(value);
  };

  const f = u ? usageFigures(u) : null;
  return (
    <section className={admin.usage} aria-labelledby="v2-pubg-usage-title">
      <div className={admin.usageHead}>
        <h2 id="v2-pubg-usage-title">{t('PUBG 호출 사용량')}</h2>
        <small aria-live="off">{usage.isFetching ? t("새로 고치는 중") : t("10초마다 새로 고침")}</small>
      </div>
      {usage.isError ? (
        <p className={admin.muted} role="alert">
          {t("사용량을 불러오지 못했습니다. 잠시 후 자동으로 다시 시도합니다.")}</p>
      ) : !u || !f ? (
        <p className={admin.muted}>{t('불러오는 중…')}</p>
      ) : (
        <>
          {!u.available ? (
            <p className={admin.muted} role="status">
              {t("지금은 사용량 기록을 읽을 수 없습니다. 분당 한도는 기본 설정값으로 동작합니다.")}</p>
          ) : null}
          {u.blocked_seconds > 0 ? (
            <p className={admin.usageAlert} role="alert">
              {t("PUBG가 호출을 잠시 막았습니다. {v0}초 뒤에 다시 호출합니다.", { v0: Math.ceil(u.blocked_seconds) })}</p>
          ) : null}
          <dl className={admin.stats}>
            <div>
              <dt>{t('분당 한도')}</dt>
              <dd className="v2-num">{t("{v0}회 호출", { v0: n(u.limit_per_minute) })}</dd>
              <small className={admin.statNote}>
                {t("{v0}, 방문자용 {v1}회 예약", { v0: t(SOURCE_COPY[u.limit_source]), v1: n(u.interactive_reserve) })}</small>
            </div>
            <div>
              <dt>{t('최근 1분 사용')}</dt>
              <dd className="v2-num">
                {n(u.window_used)} / {n(u.limit_per_minute)}
              </dd>
              <div className={admin.meter} role="meter" aria-label={t('최근 1분 사용률')} aria-valuemin={0} aria-valuemax={100} aria-valuenow={f.windowPct} data-hot={f.windowPct >= 90 || undefined}>
                <span style={{ width: `${f.windowPct}%` }} />
              </div>
            </div>
            <div>
              <dt>{t('PUBG 기준 남은 횟수')}</dt>
              <dd className="v2-num">{u.observed_remaining == null ? "—" : t("{v0}회 호출", { v0: n(u.observed_remaining) })}</dd>
              <small className={admin.statNote}>
                {u.observed_at ? t("{v0} 응답 기준", { v0: new Date(u.observed_at * 1000).toLocaleTimeString(locale) }) : t("아직 응답 기록 없음")}
                {u.observed_limit_per_minute ? t(", PUBG 한도 분당 {v0}회", { v0: n(u.observed_limit_per_minute) }) : ""}
              </small>
            </div>
            <div>
              <dt>{t('이번 시간 호출')}</dt>
              <dd className="v2-num">{t("{v0}회 호출", { v0: n(f.thisHour) })}</dd>
              <small className={admin.statNote}>
                {t("시간당 최대 {v0}회, 경기 기록 내려받기 {v1}회", { v0: n(f.hourCapacity), v1: n(f.thisHourDownloads) })}</small>
            </div>
          </dl>
          <div className={admin.usageDay}>
            <p className={admin.muted}>
              {t("최근 24시간: 한도 적용 호출 {v0}회, 경기 기록 내려받기 {v1}회, 거절 {v2}회. 가장 바빴던 시간의 평균은 분당 {v3}회입니다.", { v0: n(f.dayMetered), v1: n(f.dayDownloads), v2: n(f.dayThrottled), v3: n(f.peakPerMinute) })}</p>
            <Bars hours={u.hourly ?? []} limit={u.limit_per_minute} />
            <div className={admin.usageAxis} aria-hidden="true">
              <span>{u.hourly?.[0] ? kstHourLabel(u.hourly[0].hour, locale) : ""}</span>
              <span>{t('지금')}</span>
            </div>
          </div>
          <form className={admin.inlineForm} onSubmit={submit} noValidate>
            <label className={admin.inline}>
              {t("분당 한도 직접 설정")}<input
                type="number"
                inputMode="numeric"
                min={1}
                max={100000}
                step={1}
                value={draft}
                placeholder={String(u.observed_limit_per_minute ?? u.configured_limit_per_minute)}
                onChange={(e) => setDraft(e.target.value)}
                aria-describedby="v2-pubg-limit-help"
              />
            </label>
            <Button type="submit" variant="primary" disabled={save.isPending || draft === ""}>
              {t("적용")}</Button>
            <Button type="button" variant="quiet" disabled={save.isPending || u.override_limit_per_minute == null} onClick={() => save.mutate(null)}>
              {t("자동 인식으로 되돌리기")}</Button>
          </form>
          <p id="v2-pubg-limit-help" className={admin.muted}>
            {t("PUBG가 한도 상향을 승인했는데 분당 한도가 자동으로 바뀌지 않았다면 승인된 값을 입력하세요. 실제 한도보다 크게 설정하면 PUBG가 호출을 거절해 분석이 느려질 수 있습니다.")}</p>
          {note ? (
            <p className={admin.muted} data-tone={note.tone} role={note.tone === "error" ? "alert" : "status"}>
              {note.text}
            </p>
          ) : null}
        </>
      )}
    </section>
  );
}
