"use client";
import { useTranslations } from "@/i18n/useTranslations";
import { useLocale } from "next-intl";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@/i18n/navigation";
import { useId, useState, type FormEvent } from "react";

import { useAuthSession } from "@/api/authQuery";
import {
  adminNoticesQueryOptions,
  createNotice,
  deleteNotice,
  noticeQueryKeys,
  updateNotice,
  type Notice,
  type NoticeWrite,
} from "@/api/notices";
import { V2_ROUTES } from "@/v2/data/paths";
import { Button, Label } from "@/v2/foundation/primitives";
import { noticeDate } from "@/v2/scenes/notices/NoticesScene";
import styles from "@/v2/scenes/notices/notices.module.css";

const EMPTY: NoticeWrite = { title: "", body: "", pinned: false, published: false };
const TITLE_MAX = 120;
const BODY_MAX = 10000;

function errorText(err: unknown): string {
  const e = err as { status?: number; code?: string } | null;
  if (e?.status === 403 || e?.code === "ADMIN_REQUIRED") return "관리자만 사용할 수 있습니다. 2단계 인증이 켜진 관리자 계정으로 로그인하세요.";
  if (e?.status === 401) return "다시 로그인한 뒤 시도하세요.";
  if (e?.status === 422) return "제목과 내용을 확인하세요.";
  return "저장하지 못했습니다. 잠시 뒤 다시 시도하세요.";
}

/**
 * Admin notice editor at /v2/admin/notices. Visible only to admins with 2FA (the same gate as the
 * account admin tools); every write is authorised again by the API from the signed token.
 */
export function NoticeAdmin() {
  const locale = useLocale();
    const t = useTranslations();
  const session = useAuthSession();
  const user = session.data?.user as { role?: string; twoFactorEnabled?: boolean } | undefined;
  const isAdmin = user?.role === "admin" && user.twoFactorEnabled === true;
  const queryClient = useQueryClient();
  const list = useQuery(adminNoticesQueryOptions({ enabled: isAdmin }));
  const [editing, setEditing] = useState<string | null>(null);
  const [form, setForm] = useState<NoticeWrite>(EMPTY);
  const [message, setMessage] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const ids = { title: useId(), body: useId() };

  const refresh = () => Promise.all([queryClient.invalidateQueries({ queryKey: noticeQueryKeys.all })]);
  const save = useMutation({
    mutationFn: (body: NoticeWrite) => (editing ? updateNotice(editing, body) : createNotice(body)),
    onSuccess: async (n) => {
      setMessage({ tone: "ok", text: n.published ? t("공지사항을 게시했습니다.") : t("초안으로 저장했습니다.") });
      setEditing(null);
      setForm(EMPTY);
      await refresh();
    },
    onError: (err) => setMessage({ tone: "error", text: errorText(err) }),
  });
  const remove = useMutation({
    mutationFn: (id: string) => deleteNotice(id),
    onSuccess: async () => {
      setMessage({ tone: "ok", text: t("공지사항을 삭제했습니다.") });
      await refresh();
    },
    onError: (err) => setMessage({ tone: "error", text: errorText(err) }),
  });

  if (session.isPending) return <p className={styles.note}>{t('확인하는 중…')}</p>;
  if (!session.data?.session) {
    return (
      <section className={styles.page}>
        <p className={styles.note}>
          {t("관리자 계정으로")}{" "}<Link href={`${V2_ROUTES.login}?next=${encodeURIComponent(V2_ROUTES.adminNotices)}`}>{t('로그인')}</Link>{t("하세요.")}</p>
      </section>
    );
  }
  if (!isAdmin) {
    return (
      <section className={styles.page}>
        <p className={styles.note} role="alert">
          {t("관리자만 사용할 수 있습니다. 2단계 인증이 켜진 관리자 계정이 필요합니다.")}</p>
      </section>
    );
  }

  function edit(n: Notice) {
    setEditing(n.notice_id);
    setForm({ title: n.title, body: n.body, pinned: n.pinned ?? false, published: n.published ?? false });
    setMessage(null);
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    const title = form.title.trim();
    const body = form.body.trim();
    if (!title || !body) {
      setMessage({ tone: "error", text: t("제목과 내용을 입력하세요.") });
      return;
    }
    save.mutate({ ...form, title, body });
  }

  return (
    <section className={styles.page} aria-labelledby="v2-notice-admin-title">
      <header className={styles.head}>
        <h1 id="v2-notice-admin-title" className={styles.title}>
          {t('공지사항 관리')}</h1>
        <p className={styles.sub}>
          {t("게시한 공지는")}{" "}<Link href={V2_ROUTES.notices}>{t('공지사항')}</Link>{t("과 홈 화면에 바로 표시됩니다.")}</p>
      </header>

      <form className={styles.editor} onSubmit={submit} aria-label={editing ? t("공지사항 수정") : t("새 공지사항")}>
        <div className={styles.field}>
          <label htmlFor={ids.title}>{t('제목')}</label>
          <input
            id={ids.title}
            value={form.title}
            maxLength={TITLE_MAX}
            onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
            required
          />
          <small>
            {form.title.length}/{TITLE_MAX}
          </small>
        </div>
        <div className={styles.field}>
          <label htmlFor={ids.body}>{t('내용')}</label>
          <textarea id={ids.body} value={form.body} maxLength={BODY_MAX} rows={10} onChange={(e) => setForm((f) => ({ ...f, body: e.target.value }))} required />
          <small>
            {form.body.length}/{BODY_MAX}
          </small>
        </div>
        <div className={styles.checks}>
          <label>
            <input type="checkbox" checked={form.pinned ?? false} onChange={(e) => setForm((f) => ({ ...f, pinned: e.target.checked }))} /> {t("상단 고정")}</label>
          <label>
            <input type="checkbox" checked={form.published ?? false} onChange={(e) => setForm((f) => ({ ...f, published: e.target.checked }))} /> {t("게시")}</label>
        </div>
        <div className={styles.actions}>
          <Button type="submit" variant="primary" disabled={save.isPending}>
            {editing ? t("수정 저장") : form.published ? t("게시하기") : t("초안 저장")}
          </Button>
          {editing ? (
            <Button
              variant="quiet"
              onClick={() => {
                setEditing(null);
                setForm(EMPTY);
              }}
            >
              {t("취소")}</Button>
          ) : null}
        </div>
        {message ? (
          <p className={styles.message} data-tone={message.tone} role={message.tone === "error" ? "alert" : "status"}>
            {t(message.text)}
          </p>
        ) : null}
      </form>

      <h2 className={styles.subTitle}>{t('등록된 공지')}</h2>
      {list.isPending ? (
        <p className={styles.note}>{t('불러오는 중…')}</p>
      ) : list.isError ? (
        <p className={styles.note} role="alert">
          {errorText(list.error)}
        </p>
      ) : (list.data?.items ?? []).length === 0 ? (
        <p className={styles.note}>{t('아직 공지사항이 없습니다.')}</p>
      ) : (
        <ul className={styles.adminList}>
          {(list.data?.items ?? []).map((n) => (
            <li key={n.notice_id} data-editing={editing === n.notice_id || undefined}>
              <div>
                <span className={styles.state} data-published={n.published || undefined}>
                  {n.published ? t("게시됨") : t("초안")}
                </span>
                {n.pinned ? <span className={styles.pin}>{t('고정')}</span> : null}
                <strong>{t(n.title)}</strong>
                <small>{n.published ? noticeDate(n.published_at, locale) : t("수정 {v0}", { v0: noticeDate(n.updated_at, locale) })}</small>
              </div>
              <div className={styles.rowActions}>
                <Button variant="ghost" onClick={() => edit(n)}>
                  {t("수정")}</Button>
                <Button
                  variant="quiet"
                  disabled={remove.isPending}
                  onClick={() => {
                    if (window.confirm(t("'{v0}' 공지를 삭제할까요?", { v0: n.title }))) remove.mutate(n.notice_id);
                  }}
                >
                  {t("삭제")}</Button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
