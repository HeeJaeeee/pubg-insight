"use client";
import { useQuery } from "@tanstack/react-query";
import { useLocale } from "next-intl";
import { useState } from "react";

import { trafficQueryOptions, type TrafficWindow } from "@/api/traffic";
import { useTranslations } from "@/i18n/useTranslations";
import admin from "@/v2/scenes/admin/admin.module.css";

const WINDOW_KEYS = ["24h", "7d"] as const;
const STATUS_KEYS = ["2xx", "3xx", "4xx", "5xx"] as const;
const CLOUDFLARE_ANALYTICS_URL = "https://dash.cloudflare.com/";

/** Derived figures for one window (pure, for tests). */
export function trafficFigures(w: TrafficWindow) {
  const requests = Math.max(0, w.requests);
  const rate = (part: number) => (requests === 0 ? 0 : part / requests);
  return {
    errorRate: rate((w.status["4xx"] ?? 0) + (w.status["5xx"] ?? 0)),
    botShare: rate(w.bots),
    megabytes: Math.round((w.bytes / 1_048_576) * 10) / 10,
  };
}

/** Site traffic for administrators, replacing the Cloudflare Traffic tab now that the zone is DNS-only. */
export function TrafficPanel() {
  const t = useTranslations();
  const locale = useLocale();
  const n = (v: number) => v.toLocaleString(locale);
  const pct = (v: number) => `${Math.round(v * 1000) / 10}%`;
  const when = (sec: number) =>
    new Date(sec * 1000).toLocaleString(locale, { month: "numeric", day: "numeric", hour: "numeric", minute: "2-digit", timeZone: "Asia/Seoul" });
  const [windowKey, setWindowKey] = useState<(typeof WINDOW_KEYS)[number]>("24h");
  const traffic = useQuery(trafficQueryOptions({ enabled: true }));
  const data = traffic.data;
  const w = data?.available ? data.windows?.[windowKey] : undefined;
  const f = w ? trafficFigures(w) : null;

  return (
    <section className={admin.usage} aria-labelledby="v2-traffic-title">
      <div className={admin.usageHead}>
        <h2 id="v2-traffic-title">{t("트래픽")}</h2>
        <small aria-live="off">
          {data?.generated_at ? `${t("집계 {v0}", { v0: when(data.generated_at) })} · ` : ""}
          {t("60초마다 새로 고침")}
        </small>
      </div>
      {traffic.isError ? (
        <p className={admin.muted} role="alert">{t("트래픽 요약을 불러오지 못했습니다")}</p>
      ) : !data ? (
        <p className={admin.muted}>{t("불러오는 중…")}</p>
      ) : !w || !f ? (
        <p className={admin.muted} role="status">{t("아직 집계된 트래픽이 없습니다")}</p>
      ) : (
        <>
          {data.stale ? (
            <p className={admin.usageAlert} role="status">{t("집계가 {v0} 이후 멈췄습니다", { v0: data.generated_at ? when(data.generated_at) : "—" })}</p>
          ) : null}
          <div className={admin.tabs} role="group" aria-label={t("트래픽 기간")}>
            {WINDOW_KEYS.map((key) => (
              <button key={key} type="button" aria-pressed={windowKey === key} onClick={() => setWindowKey(key)}>
                {key === "24h" ? t("24시간") : t("7일")}
              </button>
            ))}
          </div>
          <dl className={admin.stats}>
            <div>
              <dt>{t("요청")}</dt>
              <dd className="v2-num">{n(w.requests)}</dd>
              <small className={admin.statNote}>{t("{v0}부터", { v0: when(w.covered_since) })}</small>
            </div>
            <div>
              <dt>{t("방문자(추정)")}</dt>
              <dd className="v2-num">{n(w.visitors)}</dd>
              <small className={admin.statNote}>{t("{v0}부터", { v0: when(w.visitors_since) })}</small>
            </div>
            <div>
              <dt>{t("전송량")}</dt>
              <dd className="v2-num">{n(f.megabytes)} MB</dd>
            </div>
            <div>
              <dt>{t("오류 응답")}</dt>
              <dd className="v2-num">{pct(f.errorRate)}</dd>
              <small className={admin.statNote}>{STATUS_KEYS.map((k) => `${k} ${n(w.status[k] ?? 0)}`).join(" · ")}</small>
            </div>
            <div>
              <dt>{t("봇 비율")}</dt>
              <dd className="v2-num">{pct(f.botShare)}</dd>
              <small className={admin.statNote}>{t("사람 {v0} · 봇 {v1}", { v0: n(w.humans), v1: n(w.bots) })}</small>
            </div>
          </dl>
          <h3>{t("많이 본 페이지")}</h3>
          <ol className={admin.sessions}>
            {w.top_paths.map((p) => (
              <li key={p.path}>
                <span>{p.path}</span>
                <span className="v2-num">{n(p.count)}</span>
              </li>
            ))}
          </ol>
          <h3>{t("유입 경로")}</h3>
          <ol className={admin.sessions}>
            {w.top_referrers.length === 0 ? <li><span>—</span></li> : null}
            {w.top_referrers.map((r) => (
              <li key={r.host}>
                <span>{r.host}</span>
                <span className="v2-num">{n(r.count)}</span>
              </li>
            ))}
          </ol>
        </>
      )}
      <a href={CLOUDFLARE_ANALYTICS_URL} target="_blank" rel="noopener noreferrer">{t("Cloudflare 방문 통계 열기")}</a>
    </section>
  );
}
