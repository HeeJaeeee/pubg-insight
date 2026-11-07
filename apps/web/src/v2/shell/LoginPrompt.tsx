"use client";
import { useEffect, useRef, useState } from "react";

import { useRouter } from "@/i18n/navigation";
import { useTranslations } from "@/i18n/useTranslations";
import { V2_ROUTES } from "@/v2/data/paths";
import styles from "@/ui/dialog.module.css";
import { barlowCondensed, nanumSquareNeo } from "@/v2/foundation/fonts";

export const LOGIN_PROMPT_EVENT = "pi-login-prompt";

/** Asks a guest to sign in before a member-only action; `next` is the address to return to afterwards. */
export function LoginPrompt() {
  const t = useTranslations();
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const [next, setNext] = useState<string | null>(null);

  useEffect(() => {
    const open = (event: Event) => setNext((event as CustomEvent<string>).detail);
    window.addEventListener(LOGIN_PROMPT_EVENT, open);
    return () => window.removeEventListener(LOGIN_PROMPT_EVENT, open);
  }, []);
  useEffect(() => {
    if (next !== null && !dialog.current?.open) dialog.current?.showModal();
  }, [next]);

  const close = () => { dialog.current?.close(); setNext(null); };
  return (
    <dialog ref={dialog} className={`${styles.dialog} v2-root ${nanumSquareNeo.variable} ${barlowCondensed.variable}`} aria-labelledby="login-prompt-title"
      onClose={() => setNext(null)} onClick={(event) => { if (event.target === dialog.current) close(); }}>
      <div className={styles.body}>
        <h2 id="login-prompt-title" className={styles.title}>{t("로그인하고 내 전적에 맞춰 분석하세요")}</h2>
        <p className={styles.text}>{t("즐겨찾기와 기본 플레이어, 경기 자동 보관, 내 무기 패치 알림, 랭크 변화 그래프, 이미지 저장까지 로그인하면 바로 쓸 수 있습니다")}</p>
        <div className={styles.actions}>
          <button type="button" className={styles.primary}
            onClick={() => { const target = next ?? "/"; close(); router.push(`${V2_ROUTES.login}?next=${encodeURIComponent(target)}`); }}>
            {t("로그인하러 가기")}
          </button>
        </div>
        <button type="button" className={styles.close} aria-label={t("닫기")} onClick={close}>
          <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><path d="M2 2l10 10M12 2L2 12" stroke="currentColor" strokeWidth="1.6" fill="none" /></svg>
        </button>
      </div>
    </dialog>
  );
}
