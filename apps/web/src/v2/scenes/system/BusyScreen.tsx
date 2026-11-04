"use client";
import { useTranslations } from "@/i18n/useTranslations";
import { Link } from "@/i18n/navigation";
import { useEffect, useRef, useState } from "react";

import { SystemScreen, systemStyles } from "@/v2/scenes/system/SystemScreen";

/** Waits between automatic retries: 10 s, 20 s, then every 40 s (spreads load while busy). */
export function busyRetryDelaySeconds(attempt: number): number {
  return Math.min(40, 10 * 2 ** Math.max(0, attempt));
}

export interface BusyScreenProps {
  /** Re-run the failed request(s). */
  onRetry: () => void;
  /** What failed; the default keeps the plain overload wording. */
  cause?: "upstream" | "network" | "crowded";
}

/**
 * Overload / timeout fallback: the service answered 502/503/504 (or not at all) even after the
 * in-request backoff. Retries by itself with a growing delay; the player can also retry now.
 */
export function BusyScreen({ onRetry, cause = "crowded" }: BusyScreenProps) {
    const t = useTranslations();
  const [attempt, setAttempt] = useState(0);
  const [left, setLeft] = useState(() => busyRetryDelaySeconds(0));
  const retry = useRef(onRetry);
  retry.current = onRetry;

  useEffect(() => {
    const id = window.setInterval(() => {
      setLeft((s) => {
        if (s > 1) return s - 1;
        retry.current();
        setAttempt((a) => a + 1);
        return busyRetryDelaySeconds(attempt + 1);
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [attempt]);

  return (
    <SystemScreen
      code="Busy"
      title={cause === "upstream" ? t('PUBG 공식 데이터를 받지 못하고 있습니다') : cause === "network" ? t('서버에 연결하지 못했습니다') : t('지금은 불러올 수 없습니다')}
      body={
        (cause === "upstream" ? t('PUBG 점검이나 일시 장애일 수 있습니다.') + " " : "") +
        t("잠시 뒤 자동으로 다시 불러옵니다. {v0}초 남았습니다.", { v0: left })
      }
      actions={
        <>
          <button
            type="button"
            className={systemStyles.primary}
            onClick={() => {
              onRetry();
              setAttempt((a) => a + 1);
              setLeft(busyRetryDelaySeconds(attempt + 1));
            }}
          >
            {t("지금 다시 시도")}</button>
          <Link href="/" className={systemStyles.secondary}>
            {t("홈으로")}</Link>
        </>
      }
    />
  );
}
