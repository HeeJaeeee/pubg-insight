"use client";
import { useTranslations } from "@/i18n/useTranslations";
import { useLocale } from "next-intl";
import { useEffect, useState } from "react";

import { readLegalOperator } from "@/v2/legal/operator";
import { AuthNotice } from "@/v2/scenes/auth/AuthKit";

export interface BanDetails {
  reason: string | null;
  /** ISO timestamp; null = no end date. */
  expiresAt: string | null;
}

type Translate = ReturnType<typeof useTranslations>;
const sourceCopy: Translate = (text, values) => text.replace(/\{(v\d+)\}/g, (match, key) => String(values?.[key] ?? match));

/** "3일 남음" / "5시간 남음" / "곧 풀립니다". */
function remainingCopy(ms: number, t: Translate): string {
  const hours = ms / 3_600_000;
  if (hours >= 48) return t("{v0}일 남음", { v0: Math.floor(hours / 24) });
  if (hours >= 1) return t("{v0}시간 남음", { v0: Math.floor(hours) });
  const minutes = Math.ceil(ms / 60_000);
  return minutes > 1 ? t("{v0}분 남음", { v0: minutes }) : t("곧 풀립니다");
}

/** The rows the notice shows (pure, for tests). */
export function banNoticeRows(details: BanDetails | null, now: number = Date.now(), locale = "ko", t: Translate = sourceCopy): { reason: string; until: string } {
  const reason = details?.reason ?? t("안내된 사유가 없습니다");
  if (!details) return { reason, until: t("확인하지 못했습니다") };
  if (!details.expiresAt) return { reason, until: t("기한 없음 (영구 정지)") };
  const end = Date.parse(details.expiresAt);
  const date = new Intl.DateTimeFormat(locale, { dateStyle: "long", timeStyle: "short", timeZone: "Asia/Seoul" }).format(end);
  return { reason, until: t("{v0}까지 ({v1})", { v0: date, v1: remainingCopy(Math.max(0, end - now), t) }) };
}

/** The code a refused sign-in carries when the account is suspended (OAuth redirect or JSON). */
export const BANNED_CODE = "BANNED_USER";

/**
 * "이용이 정지된 계정입니다" with the reason and end date. `token` is the signed notice the refused
 * sign-in carried; it is verified by the site before its contents are shown.
 */
export function BannedNotice({ token }: { token: string | null }) {
    const t = useTranslations();
  const locale = useLocale();
  const [details, setDetails] = useState<BanDetails | null>(null);
  const [state, setState] = useState<"loading" | "ok" | "unknown">(token ? "loading" : "unknown");
  useEffect(() => {
    if (!token) {
      setState("unknown");
      return;
    }
    let cancelled = false;
    setState("loading");
    fetch("/api/account/ban-notice", {
      method: "POST",
      credentials: "same-origin",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ token }),
    })
      .then(async (res) => {
        if (!res.ok) throw new Error(String(res.status));
        const body = (await res.json()) as BanDetails;
        if (!cancelled) {
          setDetails({ reason: body.reason ?? null, expiresAt: body.expiresAt ?? null });
          setState("ok");
        }
      })
      .catch(() => {
        if (!cancelled) setState("unknown");
      });
    return () => {
      cancelled = true;
    };
  }, [token]);

  const operator = readLegalOperator();
  const rows = banNoticeRows(state === "ok" ? details : null, Date.now(), locale, t);
  return (
    <AuthNotice tone="error">
      <p>
        <strong>{t('이용이 정지된 계정입니다.')}</strong> {t("정지가 풀릴 때까지 로그인할 수 없습니다.")}</p>
      {state === "loading" ? (
        <p>{t('정지 내용을 확인하는 중…')}</p>
      ) : state === "ok" ? (
        <dl data-ban-notice="">
          <div>
            <dt>{t('정지 사유')}</dt>
            <dd>{t(rows.reason)}</dd>
          </div>
          <div>
            <dt>{t('정지 기한')}</dt>
            <dd>{rows.until}</dd>
          </div>
        </dl>
      ) : null}
      <p>
        {t("정지가 잘못되었다고 생각되면")}{" "}<a href={`mailto:${operator.email}`}>{operator.email}</a>{t("로 문의하세요.")}</p>
    </AuthNotice>
  );
}
