"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useLocale } from "next-intl";
import { usePathname } from "next/navigation";
import { TurnstileWidget } from "@/app/[locale]/(armory)/turnstile-widget";
import styles from "@/ui/dialog.module.css";
import { barlowCondensed, nanumSquareNeo } from "@/v2/foundation/fonts";
import { useQueryClient } from "@tanstack/react-query";
import { playerQueryOptions } from "@/api/product";
import { prewarmGrant, type HumanCheck, type HumanGrant } from "@/api/humanVerification";

const PLAYER_LINK = /\/players\/(steam|kakao|psn|xbox)\/([^/?#]+)/;

/** One dialog serves parallel product requests; each grant is restricted to its requested resource. */
export function HumanVerification() {
  const locale = useLocale();
  const en = locale === "en";
  const pathname = usePathname();
  const queryClient = useQueryClient();
  const checks = useRef(new Set<HumanCheck>());
  const [queue, setQueue] = useState<HumanCheck[]>([]);
  const [error, setError] = useState(false);
  // `open`: the dialog hosts a running widget; `loud`: the person can see it (checkbox needed, failure or a slow solve).
  const [open, setOpen] = useState(false);
  const [loud, setLoud] = useState(false);
  const [reset, setReset] = useState(0);
  const dialog = useRef<HTMLDialogElement>(null);
  const active = queue[0];
  const busy = useRef(false);
  // A Turnstile token solved while the user is still typing; it is scope-free until /api/pubg/verify binds it.
  const [warm, setWarm] = useState(false);
  const [warmReset, setWarmReset] = useState(0);
  const warmToken = useRef<{ token: string; at: number } | null>(null);
  const finish = useCallback((grant: HumanGrant | null) => {
    active?.complete(grant);
    setError(false);
    busy.current = false;
    setReset((value) => value + 1);
  }, [active]);
  useEffect(() => {
    const receive = (event: Event) => {
      const check = (event as CustomEvent<HumanCheck>).detail;
      if (check.signal.aborted) return;
      checks.current.add(check);
      check.signal.addEventListener("abort", () => {
        checks.current.delete(check);
        setQueue((current) => current.filter((item) => item !== check));
      }, { once: true });
      setQueue((current) => [...current, check]);
    };
    window.addEventListener("pubg-human-check", receive);
    return () => window.removeEventListener("pubg-human-check", receive);
  }, []);
  useEffect(() => {
    // Typing a nickname or pointing at a player link means a player page is likely next.
    const arm = (event: Event) => { if ((event.target as Element | null)?.closest?.("form[data-pubg-search], a[href*='/players/']")) setWarm(true); };
    const events = ["focusin", "pointerover", "touchstart"];
    for (const name of events) document.addEventListener(name, arm, { passive: true });
    // After a short dwell (touch: at once) also get the grant and start the player lookup, so the first
    // click on a not-yet-stored player skips the 428 round trip and the PUBG read starts early.
    let dwell: ReturnType<typeof setTimeout> | undefined;
    const intent = (event: Event) => {
      clearTimeout(dwell);
      const href = (event.target as Element | null)?.closest?.("a[href*='/players/']")?.getAttribute("href") ?? "";
      const match = PLAYER_LINK.exec(href);
      if (!match) return;
      const platform = match[1]!;
      let name: string;
      try { name = decodeURIComponent(match[2]!); } catch { return; }
      dwell = setTimeout(() => {
        void prewarmGrant(platform, name)?.then((grant) => { if (grant) void queryClient.prefetchQuery(playerQueryOptions(platform, name)); });
      }, event.type === "touchstart" ? 0 : 120);
    };
    const cancel = () => clearTimeout(dwell);
    document.addEventListener("pointerover", intent, { passive: true });
    document.addEventListener("touchstart", intent, { passive: true });
    document.addEventListener("pointerout", cancel, { passive: true });
    return () => {
      for (const name of events) document.removeEventListener(name, arm);
      document.removeEventListener("pointerover", intent);
      document.removeEventListener("touchstart", intent);
      document.removeEventListener("pointerout", cancel);
      clearTimeout(dwell);
    };
  }, [queryClient]);
  useEffect(() => () => {
    // a speculative check outlives the click that navigates: the page's own request joins it
    for (const check of checks.current) if (!check.speculative) check.complete(null);
  }, [pathname]);
  const submit = useCallback(async (token: string, fromWarm: boolean) => {
    if (!active || active.signal.aborted || busy.current) return;
    busy.current = true;
    try {
      const response = await fetch("/api/pubg/verify", { method: "POST", credentials: "same-origin",
        headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token, scope: active.scope }),
        signal: AbortSignal.any([active.signal, AbortSignal.timeout(12_000)]) });
      if (active.signal.aborted) return;
      if (!response.ok) throw new Error("verification failed");
      finish(await response.json() as HumanGrant);
    } catch {
      if (active.signal.aborted) return;
      busy.current = false;
      if (active.speculative) { finish(null); return; }
      setLoud(true);
      if (fromWarm) setOpen(true); else setError(true);
    }
  }, [active, finish]);
  /** Spend the pre-solved token, if any, on the active check and ask the hidden widget for the next one. */
  const spendWarm = useCallback(() => {
    const held = warmToken.current;
    warmToken.current = null;
    if (!held || Date.now() - held.at > 240_000) return false;
    setWarmReset((value) => value + 1);
    void submit(held.token, true);
    return true;
  }, [submit]);
  useEffect(() => {
    busy.current = false;
    setError(false);
    setLoud(false);
    setOpen(Boolean(active) && !spendWarm());
  }, [active]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (open && !dialog.current?.open) dialog.current?.show(); // not modal: a quiet solve must not block the page
    if (!open) dialog.current?.close();
    if (!open || loud) return;
    const timer = setTimeout(() => { if (active?.speculative) finish(null); else setLoud(true); }, 10_000); // a solve this slow deserves a visible state (a speculative one just gives up)
    return () => clearTimeout(timer);
  }, [open, loud]); // eslint-disable-line react-hooks/exhaustive-deps
  const onWarmToken = useCallback((token: string | undefined) => {
    warmToken.current = token ? { token, at: Date.now() } : null;
    if (token && active && !busy.current) spendWarm();
  }, [active, spendWarm]);
  const onInteractive = useCallback((needed: boolean) => { if (needed) { if (active?.speculative) finish(null); else setLoud(true); } }, [active, finish]);
  const onToken = useCallback((token: string | undefined) => {
    if (token) void submit(token, false);
    else if (active?.speculative) finish(null);
    else { setLoud(true); setError(true); }
  }, [submit, active, finish]);
  return <>
    {warm && <div aria-hidden style={{ position: "fixed", left: -1000, top: 0 }}>
      <TurnstileWidget required resetKey={warmReset} onToken={onWarmToken} action="pubg-acquire" siteKey={process.env.NEXT_PUBLIC_PUBG_ACQUISITION_TURNSTILE_SITE_KEY ?? ""} />
    </div>}
    <dialog ref={dialog} className={`${styles.dialog} v2-root ${nanumSquareNeo.variable} ${barlowCondensed.variable}`} data-quiet={loud ? undefined : ""} aria-labelledby="pubg-human-title"
      onKeyDown={(event) => { if (event.key === "Escape") finish(null); }}>
      <div className={styles.body}>
        <h2 id="pubg-human-title" className={styles.title}>{en ? "Security check" : "보안 확인"}</h2>
        <div className={styles.widget}>
          {open && <TurnstileWidget required resetKey={reset} onToken={onToken} onInteractive={onInteractive} action="pubg-acquire" siteKey={process.env.NEXT_PUBLIC_PUBG_ACQUISITION_TURNSTILE_SITE_KEY ?? ""} />}
        </div>
        {error && <p role="alert" className={styles.error}>{en ? "Verification failed. Please try again." : "인증하지 못했습니다. 다시 시도해 주세요."}</p>}
        <div className={styles.actions}>
          {error && <button type="button" className={styles.primary} onClick={() => { setError(false); setReset((value) => value + 1); }}>{en ? "Try again" : "다시 시도"}</button>}
          <button type="button" className={styles.ghost} onClick={() => finish(null)}>{en ? "Cancel" : "취소"}</button>
        </div>
      </div>
    </dialog></>;
}
