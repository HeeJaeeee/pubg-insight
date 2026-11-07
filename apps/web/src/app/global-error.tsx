"use client";
import { createTranslator } from "next-intl";
import { useEffect, useState } from "react";
import { messageKey } from "@/i18n/messageKey";
import ko from "@/messages/ko.json";
import en from "@/messages/en.json";

/**
 * Last-resort boundary for errors in the root layout. It renders its own document without the
 * app's stylesheets, so the styling is inline and self-contained (dark, matches the v2 palette).
 */
export default function GlobalError({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  const [locale, setLocale] = useState("ko");
  useEffect(() => setLocale(window.location.pathname.startsWith("/en/") ? "en" : "ko"), []);
  const messages: Record<string, string> = locale === "en" ? en : ko;
  const translate = createTranslator({ locale, messages });
  const t = (text: string, values?: Record<string, string>) => translate(messageKey(text), values);
  return (
    <html lang={locale}>
      <head>
        <link rel="stylesheet" href="/fonts/maintenance/fonts.css" />
        <link rel="stylesheet" href="/fonts/maintenance/pretendard.css" />
      </head>
      <body style={{ margin: 0, minHeight: "100dvh", display: "grid", placeItems: "center", background: "rgb(10 12 13)", color: "rgb(236 234 228)", fontFamily: "'Nanum Square Neo', 'Pretendard Variable', Pretendard, system-ui, -apple-system, 'Segoe UI', 'Apple SD Gothic Neo', 'Malgun Gothic', sans-serif" }}>
        <title>{t('오류 · PUBG Insight')}</title>
        <main style={{ maxWidth: 520, padding: 24, display: "grid", gap: 16 }}>
          <p style={{ margin: 0, fontSize: 13, letterSpacing: "0.12em" }}>
            <span style={{ fontWeight: 500, color: "rgb(167 169 164)" }}>PUBG</span> <span style={{ fontWeight: 700 }}>INSIGHT</span>
          </p>
          <h1 style={{ margin: 0, fontSize: 32, lineHeight: 1.2 }}>{t('서비스를 표시하지 못했습니다')}</h1>
          <p style={{ margin: 0, lineHeight: 1.7, color: "rgb(167 169 164)" }}>
            {t("일시적인 문제일 수 있습니다. 다시 시도해도 계속되면 잠시 후 이용해 주세요.")}{error.digest ? t(" (오류 코드 {v0})", { v0: error.digest }) : ""}
          </p>
          <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
            <button
              type="button"
              onClick={() => retry()}
              style={{ minHeight: 48, padding: "0 24px", border: 0, background: "rgb(242 194 48)", color: "rgb(16 18 20)", fontSize: 15, fontWeight: 700, cursor: "pointer" }}
            >
              {t("다시 시도")}</button>
            <a href={locale === "en" ? "/en" : "/"} style={{ minHeight: 48, display: "inline-flex", alignItems: "center", padding: "0 24px", color: "rgb(236 234 228)", boxShadow: "inset 0 0 0 1px rgb(255 255 255 / 24%)", textDecoration: "none" }}>
              {t("홈으로")}</a>
          </div>
        </main>
      </body>
    </html>
  );
}
