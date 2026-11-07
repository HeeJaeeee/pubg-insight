"use client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";

import { useAuthSession } from "@/api/authQuery";
import { endMaintenance, fetchMaintenance, kstInputToIso, maintenanceQueryKey, startMaintenance } from "@/api/maintenance";
import { Link } from "@/i18n/navigation";
import { useTranslations } from "@/i18n/useTranslations";
import { V2_ROUTES } from "@/v2/data/paths";
import { Button } from "@/v2/foundation/primitives";
import admin from "@/v2/scenes/admin/admin.module.css";
import styles from "@/v2/scenes/notices/notices.module.css";

/** Turn the service maintenance mode on or off (ADR 0011). Only administrators with two-factor reach this. */
export function MaintenanceAdmin() {
  const t = useTranslations();
  const session = useAuthSession();
  const queryClient = useQueryClient();
  const me = session.data?.user as { role?: string; twoFactorEnabled?: boolean } | undefined;
  const isAdmin = me?.role === "admin" && me.twoFactorEnabled === true;
  const state = useQuery({ queryKey: maintenanceQueryKey, queryFn: fetchMaintenance, enabled: isAdmin, refetchInterval: 15_000, retry: false });
  const [message, setMessage] = useState("");
  const [until, setUntil] = useState("");
  const [confirming, setConfirming] = useState(false);
  const [note, setNote] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const on = state.data?.enabled === true;

  const start = useMutation({
    mutationFn: () => startMaintenance({ message: message.trim(), until: kstInputToIso(until) }),
    onSuccess: (data) => {
      queryClient.setQueryData(maintenanceQueryKey, data);
      setConfirming(false);
      setNote({ tone: "ok", text: t("점검을 시작했습니다") });
    },
    onError: () => setNote({ tone: "error", text: t("저장하지 못했습니다 잠시 후 다시 시도하세요") }),
  });
  const stop = useMutation({
    mutationFn: endMaintenance,
    onSuccess: (data) => {
      queryClient.setQueryData(maintenanceQueryKey, data);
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

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const end = kstInputToIso(until);
    if (until && (!end || new Date(end).getTime() <= Date.now())) {
      setNote({ tone: "error", text: t("종료 시각은 지금 이후여야 합니다") });
      return;
    }
    setNote(null);
    if (!on && !confirming) {
      setConfirming(true);
      return;
    }
    start.mutate();
  };
  const minutes = state.data?.expires_in_seconds != null ? Math.max(1, Math.round(state.data.expires_in_seconds / 60)) : null;
  const busy = start.isPending || stop.isPending;
  const status = state.isError
    ? t("상태를 불러오지 못했습니다")
    : state.isPending
      ? t("불러오는 중…")
      : on
        ? t("점검 중 - 관리자만 접속할 수 있습니다")
        : t("점검 중이 아닙니다");

  return (
    <section className={styles.page} aria-labelledby="v2-maintenance-title">
      <h1 id="v2-maintenance-title">{t("점검 모드")}</h1>
      <div className={admin.usage}>
        <p className={admin.muted} role="status">
          {status}
          {on && minutes != null ? ` ${t("{v0}분 뒤 자동 종료", { v0: minutes })}` : ""}
        </p>
        <form className={admin.inlineForm} onSubmit={submit} noValidate>
          <label className={admin.inline}>
            {t("점검 안내 문구")}
            <textarea
              value={message}
              maxLength={300}
              rows={2}
              placeholder={on ? (state.data?.message ?? "") : ""}
              onChange={(e) => { setMessage(e.target.value); setConfirming(false); }}
            />
          </label>
          <label className={admin.inline}>
            {t("예상 종료 시각 (KST)")}
            <input type="datetime-local" value={until} onChange={(e) => { setUntil(e.target.value); setConfirming(false); }} />
          </label>
          {on ? (
            <>
              <Button type="submit" variant="quiet" disabled={busy}>{t("변경 저장")}</Button>
              <Button type="button" variant="primary" disabled={busy} onClick={() => stop.mutate()}>{t("점검 종료")}</Button>
            </>
          ) : (
            <Button type="submit" variant="primary" disabled={busy || state.isPending}>
              {confirming ? t("정말 시작합니다") : t("점검 시작")}
            </Button>
          )}
        </form>
        {note ? (
          <p className={admin.muted} data-tone={note.tone} role={note.tone === "error" ? "alert" : "status"}>
            {note.text}
          </p>
        ) : null}
      </div>
    </section>
  );
}
