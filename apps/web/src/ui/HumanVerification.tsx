"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useLocale } from "next-intl";
import { usePathname } from "next/navigation";
import { TurnstileWidget } from "@/app/[locale]/(armory)/turnstile-widget";
import type { HumanCheck, HumanGrant } from "@/api/humanVerification";

/** One dialog serves parallel product requests; each grant is restricted to its requested resource. */
export function HumanVerification() {
  const locale = useLocale();
  const en = locale === "en";
  const pathname = usePathname();
  const checks = useRef(new Set<HumanCheck>());
  const [queue, setQueue] = useState<HumanCheck[]>([]);
  const [error, setError] = useState(false);
  const [reset, setReset] = useState(0);
  const dialog = useRef<HTMLDialogElement>(null);
  const active = queue[0];
  const busy = useRef(false);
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
  useEffect(() => () => {
    for (const check of checks.current) check.complete(null);
  }, [pathname]);
  useEffect(() => {
    busy.current = false;
    setError(false);
    if (active && !dialog.current?.open) dialog.current?.showModal();
    if (!active) dialog.current?.close();
  }, [active]);
  const onToken = useCallback(async (token: string | undefined) => {
    if (!token || !active || active.signal.aborted || busy.current) return;
    busy.current = true;
    try {
      const response = await fetch("/api/pubg/verify", { method: "POST", credentials: "same-origin",
        headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token, scope: active.scope }),
        signal: AbortSignal.any([active.signal, AbortSignal.timeout(12_000)]) });
      if (active.signal.aborted) return;
      if (!response.ok) throw new Error("verification failed");
      finish(await response.json() as HumanGrant);
    } catch { if (!active.signal.aborted) { busy.current = false; setError(true); } }
  }, [active, finish]);
  return <dialog ref={dialog} aria-labelledby="pubg-human-title" onCancel={(event) => { event.preventDefault(); finish(null); }}
    style={{ color: "var(--color-text)", background: "var(--color-surface)", border: "1px solid var(--color-text-muted)", padding: 24, borderRadius: 8, maxWidth: "calc(100vw - 24px)" }}>
    <h2 id="pubg-human-title">{en ? "Security check" : "보안 인증"}</h2>
    {active && <TurnstileWidget required resetKey={reset} onToken={onToken} action="pubg-acquire" siteKey={process.env.NEXT_PUBLIC_PUBG_ACQUISITION_TURNSTILE_SITE_KEY ?? ""} />}
    {error && <p role="alert">{en ? "Verification failed. Please try again." : "인증하지 못했습니다. 다시 시도해 주세요."}</p>}
    {error && <button type="button" onClick={() => { setError(false); setReset((value) => value + 1); }}>{en ? "Try again" : "다시 시도"}</button>}
    <button type="button" onClick={() => finish(null)}>{en ? "Cancel" : "취소"}</button>
  </dialog>;
}
