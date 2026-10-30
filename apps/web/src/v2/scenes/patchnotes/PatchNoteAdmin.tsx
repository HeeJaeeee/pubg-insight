"use client";
import { useTranslations } from "@/i18n/useTranslations";
import { useLocale } from "next-intl";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@/i18n/navigation";
import { useState } from "react";

import { useAuthSession } from "@/api/authQuery";
import { adminPatchNotesQueryOptions, approvePatchNote, patchNoteQueryKeys } from "@/api/patchNotes";
import { V2_ROUTES } from "@/v2/data/paths";
import { Button } from "@/v2/foundation/primitives";
import { noticeDate } from "@/v2/scenes/notices/NoticesScene";
import base from "@/v2/scenes/notices/notices.module.css";
import { PatchChanges } from "@/v2/scenes/patchnotes/PatchNotesScene";
import styles from "@/v2/scenes/patchnotes/patchnotes.module.css";

/**
 * Patch-note review at /admin/patch-notes (admins with 2FA; the API checks again). A note waits
 * here when some official weapon lines could not be structured: compare the extracted rows with
 * the notice, then publish.
 */
export function PatchNoteAdmin() {
  const t = useTranslations();
  const locale = useLocale();
  const session = useAuthSession();
  const user = session.data?.user as { role?: string; twoFactorEnabled?: boolean } | undefined;
  const isAdmin = user?.role === "admin" && user.twoFactorEnabled === true;
  const queryClient = useQueryClient();
  const list = useQuery(adminPatchNotesQueryOptions({ enabled: isAdmin }));
  const [message, setMessage] = useState<string | null>(null);
  const approve = useMutation({
    mutationFn: approvePatchNote,
    onSuccess: async (n) => {
      setMessage(t("업데이트 {v0}을 게시했습니다．", { v0: n.version }));
      await queryClient.invalidateQueries({ queryKey: patchNoteQueryKeys.all });
    },
    onError: () => setMessage(t("게시하지 못했습니다. 잠시 뒤 다시 시도하세요.")),
  });

  if (session.isPending) return <p className={base.note}>{t("확인하는 중…")}</p>;
  if (!session.data?.session) {
    return (
      <section className={base.page}>
        <p className={base.note}>
          {t("관리자 계정으로")} <Link href={`${V2_ROUTES.login}?next=${encodeURIComponent(V2_ROUTES.adminPatchNotes)}`}>{t("로그인")}</Link>
          {t("하세요.")}
        </p>
      </section>
    );
  }
  if (!isAdmin) {
    return (
      <section className={base.page}>
        <p className={base.note} role="alert">
          {t("관리자만 사용할 수 있습니다. 2단계 인증이 켜진 관리자 계정이 필요합니다.")}
        </p>
      </section>
    );
  }

  const items = list.data?.items ?? [];
  const waiting = items.filter((n) => n.status === "review");
  return (
    <section className={base.page} aria-labelledby="v2-patch-admin-title">
      <header className={base.head}>
        <h1 id="v2-patch-admin-title" className={base.title}>
          {t("패치노트 검토")}
        </h1>
        <p className={base.sub}>{t("규칙으로 정리하지 못한 줄이 있는 업데이트입니다. 정리된 행이 공지와 같은지 확인한 뒤 게시하세요.")}</p>
      </header>
      {message ? (
        <p className={base.note} role="status">
          {message}
        </p>
      ) : null}
      {list.isPending ? (
        <p className={base.note} aria-busy="true">
          {t("패치노트를 불러오는 중…")}
        </p>
      ) : list.isError ? (
        <p className={base.note}>{t("패치노트를 불러오지 못했습니다. 잠시 뒤 다시 시도하세요.")}</p>
      ) : waiting.length === 0 ? (
        <p className={base.note}>{t("검토를 기다리는 업데이트가 없습니다．")}</p>
      ) : (
        waiting.map((n) => (
          <article key={n.news_id} className={styles.review}>
            <h2 className={base.subTitle}>
              {t("업데이트 {v0}", { v0: n.version })} · {noticeDate(n.published_on, locale)}
            </h2>
            <PatchChanges note={n} />
            <p className={base.note}>{t("정리하지 못한 공지 줄 (게시 화면에는 나오지 않습니다)")}</p>
            <ul className={styles.unparsed}>
              {n.unparsed.map((line, i) => (
                <li key={i}>{line}</li>
              ))}
            </ul>
            <a className={styles.source} href={n.source_url} target="_blank" rel="noopener noreferrer">
              {t("공지 전문 보기")} ↗
            </a>
            <Button type="button" variant="primary" disabled={approve.isPending} onClick={() => approve.mutate(n.news_id)}>
              {t("확인했고 게시")}
            </Button>
          </article>
        ))
      )}
    </section>
  );
}
