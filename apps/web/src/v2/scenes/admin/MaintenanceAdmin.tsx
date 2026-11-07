"use client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState, type FormEvent } from "react";

import { useAuthSession } from "@/api/authQuery";
import { endMaintenance, fetchMaintenance, kstInputToIso, maintenanceQueryKey, startMaintenance, type MaintenanceRequest } from "@/api/maintenance";
import { Link } from "@/i18n/navigation";
import { useTranslations } from "@/i18n/useTranslations";
import { V2_ROUTES } from "@/v2/data/paths";
import { Button } from "@/v2/foundation/primitives";
import styles from "@/v2/scenes/notices/notices.module.css";
import maint from "@/v2/scenes/admin/maintenance.module.css";

const PRESETS = ["15", "30", "60", "120", "custom", "none"] as const;
type Preset = (typeof PRESETS)[number] | "keep";
const EXTENSIONS = [15, 30, 60] as const;
const MAX_AHEAD_MS = 24 * 3_600_000;

/** "HH:MM" in Korea time. */
function kstClock(iso: string | null | undefined): string | null {
  const at = iso ? new Date(iso) : null;
  if (!at || Number.isNaN(at.getTime())) return null;
  const kst = new Date(at.getTime() + 9 * 3_600_000);
  return `${String(kst.getUTCHours()).padStart(2, "0")}:${String(kst.getUTCMinutes()).padStart(2, "0")}`;
}

/** Turn the service maintenance mode on, extend it or end it (ADR 0011). Only administrators with two-factor reach this. */
export function MaintenanceAdmin() {
  const t = useTranslations();
  const session = useAuthSession();
  const queryClient = useQueryClient();
  const me = session.data?.user as { role?: string; twoFactorEnabled?: boolean } | undefined;
  const isAdmin = me?.role === "admin" && me.twoFactorEnabled === true;
  const state = useQuery({ queryKey: maintenanceQueryKey, queryFn: fetchMaintenance, enabled: isAdmin, refetchInterval: 15_000, retry: false });
  const on = state.data?.enabled === true;
  const loginLink = useQuery({
    queryKey: ["admin", "maintenance-login"],
    queryFn: async () => {
      const response = await fetch("/api/admin/maintenance-login", { credentials: "same-origin", cache: "no-store" });
      if (!response.ok) throw new Error("login address unavailable");
      return ((await response.json()) as { path: string }).path;
    },
    enabled: isAdmin && on,
    staleTime: Infinity,
    retry: false,
  });
  const [copied, setCopied] = useState(false);

  const [message, setMessage] = useState("");
  const [preset, setPreset] = useState<Preset>("30");
  const [custom, setCustom] = useState("");
  const [confirming, setConfirming] = useState(false);
  const [note, setNote] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const seeded = useRef(false);

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 15_000);
    return () => clearInterval(timer);
  }, []);
  // while it is on, the form starts from what visitors currently see
  useEffect(() => {
    if (!state.data || seeded.current) return;
    seeded.current = true;
    if (state.data.enabled) {
      setMessage(state.data.message ?? "");
      setPreset("keep");
    }
  }, [state.data]);

  const apply = useMutation({
    mutationFn: (body: MaintenanceRequest) => startMaintenance(body),
    onSuccess: (data, body) => {
      queryClient.setQueryData(maintenanceQueryKey, data);
      setConfirming(false);
      setNote({ tone: "ok", text: t(on ? "변경을 저장했습니다" : "점검을 시작했습니다") });
      if (body.until !== undefined) setPreset("keep");
    },
    onError: () => setNote({ tone: "error", text: t("저장하지 못했습니다 잠시 후 다시 시도하세요") }),
  });
  const stop = useMutation({
    mutationFn: endMaintenance,
    onSuccess: (data) => {
      queryClient.setQueryData(maintenanceQueryKey, data);
      setPreset("30");
      setNote({ tone: "ok", text: t("점검을 종료했습니다") });
    },
    onError: () => setNote({ tone: "error", text: t("저장하지 못했습니다 잠시 후 다시 시도하세요") }),
  });

  if (session.isPending) return <p className={styles.note}>{t("확인하는 중…")}</p>;
  if (!session.data?.session) {
    return (
      <section className={styles.page}>
        <p className={styles.note}>
          {t("관리자 계정으로")} <Link href={`${V2_ROUTES.login}?next=${encodeURIComponent(V2_ROUTES.adminMaintenance)}`}>{t("로그인")}</Link>
          {t("하세요.")}
        </p>
      </section>
    );
  }
  if (!isAdmin) {
    return (
      <section className={styles.page}>
        <p className={styles.note} role="alert">
          {t("관리자만 사용할 수 있습니다. 2단계 인증을 켠 관리자 계정이 필요합니다.")}
        </p>
      </section>
    );
  }

  const data = state.data;
  const untilMs = data?.until ? new Date(data.until).getTime() : null;
  const span = (seconds: number) => {
    const s = Math.max(0, Math.round(seconds));
    if (s >= 3600) return t("{v0}시간 {v1}분", { v0: Math.floor(s / 3600), v1: Math.floor((s % 3600) / 60) });
    if (s >= 60) return t("{v0}분", { v0: Math.ceil(s / 60) });
    return t("{v0}초", { v0: s });
  };
  const sinceFetch = state.dataUpdatedAt ? (now - state.dataUpdatedAt) / 1000 : 0;
  const expiresIn = data?.expires_in_seconds != null ? data.expires_in_seconds - sinceFetch : null;
  const remaining = untilMs != null ? (untilMs - now) / 1000 : expiresIn;
  const busy = apply.isPending || stop.isPending;

  const resolveUntil = (): { until: string | null | undefined; error?: string } => {
    if (preset === "keep") return { until: undefined };
    if (preset === "none") return { until: null };
    if (preset === "custom") {
      const iso = kstInputToIso(custom);
      if (!iso) return { until: null, error: t("종료 시각을 입력하세요") };
      const at = new Date(iso).getTime();
      if (at <= Date.now()) return { until: null, error: t("종료 시각은 지금 이후여야 합니다") };
      if (at - Date.now() > MAX_AHEAD_MS) return { until: null, error: t("종료 시각은 24시간 안이어야 합니다") };
      return { until: iso };
    }
    return { until: new Date(Date.now() + Number(preset) * 60_000).toISOString() };
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const { until, error } = resolveUntil();
    if (error) {
      setNote({ tone: "error", text: error });
      return;
    }
    setNote(null);
    if (!on && !confirming) {
      setConfirming(true);
      return;
    }
    // "keep" sends the current end time again so the dead-man expiry follows it
    apply.mutate({ message: message.trim(), until: until === undefined ? (data?.until ?? null) : until });
  };
  const extend = (minutes: number) => {
    const base = Math.max(untilMs ?? 0, Date.now());
    const next = base + minutes * 60_000;
    if (next - Date.now() > MAX_AHEAD_MS) {
      setNote({ tone: "error", text: t("종료 시각은 24시간 안이어야 합니다") });
      return;
    }
    setNote(null);
    apply.mutate({ message: (data?.message ?? message).trim(), until: new Date(next).toISOString() });
  };

  const stateLabel = state.isError ? t("상태를 불러오지 못했습니다") : state.isPending ? t("불러오는 중…") : on ? t("점검 중") : t("정상 운영");
  const startClock = kstClock(data?.set_at);
  const endClock = kstClock(data?.until);

  return (
    <section className={styles.page} aria-labelledby="v2-maintenance-title">
      <header className={styles.head}>
        <h1 id="v2-maintenance-title" className={styles.title}>{t("점검 관리")}</h1>
      </header>
      <div className={maint.layout}>
        <div className={maint.state} data-on={on || undefined} data-loading={state.isPending || undefined}>
          <p className={maint.stateName} role="status">
            <span className={maint.mark} aria-hidden="true" />
            {stateLabel}
          </p>
          {on && remaining != null ? (
            <p className={maint.remaining} aria-label={untilMs != null ? t("종료 예정까지") : t("자동 종료까지")}>
              {span(remaining)}
              <small>{untilMs != null ? t("종료 예정까지") : t("자동 종료까지")}</small>
            </p>
          ) : null}
          {on ? (
            <>
              <dl className={maint.facts}>
                <div>
                  <dt>{t("시작")}</dt>
                  <dd className="v2-num">{startClock ? `${startClock} KST` : "—"}</dd>
                </div>
                <div>
                  <dt>{t("종료 예정")}</dt>
                  <dd className="v2-num">{endClock ? `${endClock} KST` : t("미정")}</dd>
                </div>
                {expiresIn != null ? (
                  <div>
                    <dt>{t("자동 종료 안전장치")}</dt>
                    <dd className="v2-num">{span(expiresIn)}</dd>
                  </div>
                ) : null}
              </dl>
              <p className={maint.shown}>{data?.message?.trim() || t("기본 안내 문구가 표시됩니다")}</p>
              {loginLink.data ? (
                <div className={maint.loginLink}>
                  <span>{t("점검 중 관리자 로그인 주소")}</span>
                  <code>{`${typeof window === "undefined" ? "" : window.location.origin}${loginLink.data}`}</code>
                  <Button
                    type="button"
                    variant="quiet"
                    onClick={() => {
                      void navigator.clipboard?.writeText(`${window.location.origin}${loginLink.data}`).then(() => setCopied(true));
                    }}
                  >
                    {copied ? t("복사했습니다") : t("복사")}
                  </Button>
                </div>
              ) : null}
            </>
          ) : null}
        </div>

        <form className={maint.controls} onSubmit={submit} noValidate>
          <label className={maint.field}>
            <span>{t("점검 안내 문구")}</span>
            <textarea value={message} maxLength={300} onChange={(e) => { setMessage(e.target.value); setConfirming(false); }} />
            <small className={maint.count}>{message.length} / 300</small>
          </label>
          <fieldset className={maint.field}>
            <legend>{t("종료 예정")}</legend>
            <div className={maint.segments}>
              {([...(on ? (["keep"] as const) : []), ...PRESETS] as Preset[]).map((value) => (
                <label key={value}>
                  <input type="radio" name="maintenance-end" value={value} checked={preset === value} onChange={() => { setPreset(value); setConfirming(false); }} />
                  <span>
                    {value === "keep" ? t("현재 유지") : value === "custom" ? t("직접 입력") : value === "none" ? t("미정") : value === "60" ? t("1시간") : value === "120" ? t("2시간") : t("{v0}분", { v0: value })}
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
          {preset === "custom" ? (
            <label className={maint.field}>
              <span>{t("예상 종료 시각 (KST)")}</span>
              <input type="datetime-local" value={custom} onChange={(e) => { setCustom(e.target.value); setConfirming(false); }} />
            </label>
          ) : null}
          {on ? (
            <div className={maint.extend}>
              <span>{t("연장")}</span>
              {EXTENSIONS.map((minutes) => (
                <Button key={minutes} type="button" variant="quiet" disabled={busy} onClick={() => extend(minutes)}>
                  {minutes === 60 ? t("+1시간") : t("+{v0}분", { v0: minutes })}
                </Button>
              ))}
            </div>
          ) : null}
          <div className={maint.actions}>
            {on ? (
              <>
                <Button type="submit" variant="primary" disabled={busy}>{t("변경 저장")}</Button>
                <Button type="button" variant="quiet" disabled={busy} onClick={() => stop.mutate()}>{t("점검 종료")}</Button>
              </>
            ) : (
              <Button type="submit" variant="primary" disabled={busy || state.isPending}>
                {confirming ? t("정말 시작합니다") : t("점검 시작")}
              </Button>
            )}
          </div>
          {note ? (
            <p className={maint.note} data-tone={note.tone} role={note.tone === "error" ? "alert" : "status"}>
              {note.text}
            </p>
          ) : null}
        </form>
      </div>
    </section>
  );
}
