"use client";
import { useTranslations } from "@/i18n/useTranslations";
import { Link } from "@/i18n/navigation";
import { useCallback, useEffect, useState } from "react";

import { useAuthSession } from "@/api/authQuery";
import { authClient } from "@/auth/client";
import { V2_ROUTES } from "@/v2/data/paths";
import { Button } from "@/v2/foundation/primitives";
import styles from "@/v2/scenes/notices/notices.module.css";
import admin from "@/v2/scenes/admin/admin.module.css";
import { PubgUsagePanel } from "@/v2/scenes/admin/PubgUsagePanel";
import { TrafficPanel } from "@/v2/scenes/admin/TrafficPanel";
import { useLocale } from "next-intl";

type AdminUser = {
  id: string;
  name: string;
  email: string;
  role: string;
  twoFactorEnabled: boolean;
  emailVerified: boolean;
  banned: boolean;
  banReason: string | null;
  banExpires: unknown;
  createdAt: unknown;
};
type UserSession = { token: string; userAgent: string | null; ipAddress: string | null; createdAt: unknown; expiresAt: unknown };
type Filter = "all" | "admin" | "banned";
type Sort = "new" | "old" | "name";

const PAGE = 25;
const BAN_DURATIONS: Array<{ label: string; seconds: number | null }> = [
  { label: "1일", seconds: 86_400 },
  { label: "7일", seconds: 7 * 86_400 },
  { label: "30일", seconds: 30 * 86_400 },
  { label: "영구", seconds: null },
];

function when(value: unknown, withTime = false): string {
  const d = value ? new Date(value as string) : null;
  if (!d || Number.isNaN(d.getTime())) return "";
  return withTime
    ? d.toLocaleString("ko-KR", { year: "numeric", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" })
    : d.toLocaleDateString("ko-KR");
}

function device(ua: string | null): string {
  if (!ua) return "알 수 없는 기기";
  const browser = /Edg\//.test(ua) ? "Edge" : /Chrome\//.test(ua) ? "Chrome" : /Firefox\//.test(ua) ? "Firefox" : /Safari\//.test(ua) ? "Safari" : "브라우저";
  const os = /Windows/.test(ua) ? "Windows" : /Android/.test(ua) ? "Android" : /iPhone|iPad/.test(ua) ? "iOS" : /Mac OS X/.test(ua) ? "macOS" : /Linux/.test(ua) ? "Linux" : "";
  return os ? `${browser} (${os})` : browser;
}

function toUser(u: unknown): AdminUser {
  const r = u as Record<string, unknown>;
  return {
    id: String(r.id),
    name: String(r.name ?? ""),
    email: String(r.email ?? ""),
    role: String(r.role ?? "user"),
    twoFactorEnabled: Boolean(r.twoFactorEnabled),
    emailVerified: Boolean(r.emailVerified),
    banned: Boolean(r.banned),
    banReason: typeof r.banReason === "string" ? r.banReason : null,
    banExpires: r.banExpires ?? null,
    createdAt: r.createdAt,
  };
}

const SORTS: Record<Sort, { sortBy: string; sortDirection: "asc" | "desc" }> = {
  new: { sortBy: "createdAt", sortDirection: "desc" },
  old: { sortBy: "createdAt", sortDirection: "asc" },
  name: { sortBy: "name", sortDirection: "asc" },
};

/**
 * Member management at /admin/users. Admins with 2FA can search, filter and sort members,
 * grant or revoke the admin role, suspend (with reason and length) or lift a suspension, see and
 * end a member's logged-in devices, and remove an account (its app data goes with it).
 * Every action is authorised again by Better Auth's admin endpoints and the admin-TOTP route guard.
 */
export function UserAdmin() {
    const locale = useLocale();
    const t = useTranslations();
  const session = useAuthSession();
  const me = session.data?.user as { id?: string; role?: string; twoFactorEnabled?: boolean } | undefined;
  const isAdmin = me?.role === "admin" && me.twoFactorEnabled === true;
  const [users, setUsers] = useState<AdminUser[] | null>(null);
  const [total, setTotal] = useState(0);
  const [offset, setOffset] = useState(0);
  const [search, setSearch] = useState("");
  const [searchField, setSearchField] = useState<"email" | "name">("email");
  const [filter, setFilter] = useState<Filter>("all");
  const [sort, setSort] = useState<Sort>("new");
  const [counts, setCounts] = useState<{ all: number; admin: number; banned: number; twoFactor: number } | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<{ tone: "ok" | "error"; text: string } | null>(null);

  const load = useCallback(
    async (nextOffset: number) => {
      const term = search.trim();
      const res = await authClient.admin.listUsers({
        query: {
          limit: PAGE,
          offset: nextOffset,
          ...SORTS[sort],
          ...(term ? { searchField, searchOperator: "contains" as const, searchValue: term } : {}),
          ...(filter === "admin"
            ? { filterField: "role", filterValue: "admin", filterOperator: "eq" as const }
            : filter === "banned"
              ? { filterField: "banned", filterValue: true, filterOperator: "eq" as const }
              : {}),
        },
      });
      if (res.error || !res.data) {
        setMessage({ tone: "error", text: t("회원 목록을 불러오지 못했습니다.") });
        return;
      }
      setUsers(res.data.users.map(toUser));
      setTotal(res.data.total ?? res.data.users.length);
      setOffset(nextOffset);
    },
    [search, searchField, filter, sort],
  );

  const loadCounts = useCallback(async () => {
    const count = async (query: Record<string, unknown>) => {
      const res = await authClient.admin.listUsers({ query: { limit: 1, ...query } });
      return res.data?.total ?? 0;
    };
    const [all, adminCount, banned, twoFactor] = await Promise.all([
      count({}),
      count({ filterField: "role", filterValue: "admin", filterOperator: "eq" }),
      count({ filterField: "banned", filterValue: true, filterOperator: "eq" }),
      count({ filterField: "twoFactorEnabled", filterValue: true, filterOperator: "eq" }),
    ]);
    setCounts({ all, admin: adminCount, banned, twoFactor });
  }, []);

  useEffect(() => {
    if (!isAdmin) return;
    void load(0);
    // search runs on submit; filter and sort apply at once
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAdmin, filter, sort]);
  useEffect(() => {
    if (isAdmin) void loadCounts();
  }, [isAdmin, loadCounts]);

  if (session.isPending) return <p className={styles.note}>{t('확인하는 중…')}</p>;
  if (!session.data?.session) {
    return (
      <section className={styles.page}>
        <p className={styles.note}>
          {t("관리자 계정으로")}{" "}<Link href={`${V2_ROUTES.login}?next=${encodeURIComponent(V2_ROUTES.adminUsers)}`}>{t('로그인')}</Link>{t("하세요.")}</p>
      </section>
    );
  }
  if (!isAdmin) {
    return (
      <section className={styles.page}>
        <p className={styles.note} role="alert">
          {t("관리자만 사용할 수 있습니다. 2단계 인증을 켠 관리자 계정이 필요합니다.")}</p>
      </section>
    );
  }

  const refresh = async () => {
    await Promise.all([load(offset), loadCounts()]);
  };
  const act = async (id: string, task: () => Promise<{ error?: unknown } | undefined>, ok: string, failed: string) => {
    setBusy(id);
    setMessage(null);
    try {
      const res = await task();
      if (res?.error) throw new Error("failed");
      setMessage({ tone: "ok", text: ok });
      await refresh();
    } catch {
      setMessage({ tone: "error", text: failed });
    } finally {
      setBusy(null);
    }
  };

  return (
    <section className={styles.page} aria-labelledby="v2-user-admin-title">
      <header className={styles.head}>
        <h1 id="v2-user-admin-title" className={styles.title}>
          {t("회원 관리")}</h1>
        <p className={styles.sub}>
          {t("관리자 권한을 받은 회원은 2단계 인증을 켜야 관리 기능을 쓸 수 있습니다.")}{" "}<Link href={V2_ROUTES.adminNotices}>{t('공지사항 관리')}</Link>{" "}<Link href={V2_ROUTES.adminMaintenance}>{t("점검 관리")}</Link>
        </p>
      </header>

      <dl className={admin.stats}>
        {[
          [t("전체 회원"), counts?.all],
          [t('관리자'), counts?.admin],
          [t('이용 정지'), counts?.banned],
          [t("2단계 인증 사용"), counts?.twoFactor],
        ].map(([label, value]) => (
          <div key={label as string}>
            <dt>{label}</dt>
            <dd className="v2-num">{value == null ? "—" : (value as number).toLocaleString(locale)}</dd>
          </div>
        ))}
      </dl>

      <PubgUsagePanel />

      <TrafficPanel />

      <form
        className={admin.toolbar}
        role="search"
        onSubmit={(e) => {
          e.preventDefault();
          void load(0);
        }}
      >
        <div className={admin.tabs} role="group" aria-label={t('회원 구분')}>
          {(
            [
              ["all", t("전체")],
              ["admin", t('관리자')],
              ["banned", t('이용 정지')],
            ] as const
          ).map(([key, label]) => (
            <button key={key} type="button" aria-pressed={filter === key} onClick={() => setFilter(key)}>
              {t(label)}
            </button>
          ))}
        </div>
        <label className={admin.inline}>
          <span className="v2-sr-only">{t('찾을 항목')}</span>
          <select value={searchField} onChange={(e) => setSearchField(e.target.value as "email" | "name")}>
            <option value="email">{t('이메일')}</option>
            <option value="name">{t('이름')}</option>
          </select>
        </label>
        <label className={admin.grow}>
          <span className="v2-sr-only">{t('검색어')}</span>
          <input type="search" value={search} maxLength={120} placeholder={t('검색어')} onChange={(e) => setSearch(e.target.value)} />
        </label>
        <Button type="submit" variant="ghost">
          {t("찾기")}</Button>
        <label className={admin.inline}>
          <span className="v2-sr-only">{t('정렬')}</span>
          <select value={sort} onChange={(e) => setSort(e.target.value as Sort)}>
            <option value="new">{t('최근 가입순')}</option>
            <option value="old">{t('오래된 가입순')}</option>
            <option value="name">{t('이름순')}</option>
          </select>
        </label>
      </form>
      {message ? (
        <p className={styles.message} data-tone={message.tone} role={message.tone === "error" ? "alert" : "status"}>
          {t(message.text)}
        </p>
      ) : null}

      <h2 className={styles.subTitle}>{t("{v0}명의 사용자", { v0: total })}</h2>
      {users === null ? (
        <p className={styles.note}>{t('불러오는 중…')}</p>
      ) : users.length === 0 ? (
        <p className={styles.note}>{t('찾는 회원이 없습니다.')}</p>
      ) : (
        <ul className={admin.list}>
          {users.map((u) => (
            <UserRow
              key={u.id}
              user={u}
              self={u.id === me?.id}
              open={open === u.id}
              busy={busy === u.id}
              onToggle={() => setOpen(open === u.id ? null : u.id)}
              act={(task, ok, failed) => act(u.id, task, ok, failed)}
              onMessage={setMessage}
            />
          ))}
        </ul>
      )}
      {total > PAGE ? (
        <div className={styles.actions}>
          <Button variant="quiet" disabled={offset === 0} onClick={() => void load(Math.max(0, offset - PAGE))}>
            {t('이전')}</Button>
          <span className={admin.pageInfo}>
            {Math.floor(offset / PAGE) + 1} / {Math.ceil(total / PAGE)}
          </span>
          <Button variant="quiet" disabled={offset + PAGE >= total} onClick={() => void load(offset + PAGE)}>
            {t("다음")}</Button>
        </div>
      ) : null}
    </section>
  );
}

interface UserRowProps {
  user: AdminUser;
  self: boolean;
  open: boolean;
  busy: boolean;
  onToggle: () => void;
  act: (task: () => Promise<{ error?: unknown } | undefined>, ok: string, failed: string) => Promise<void>;
  onMessage: (m: { tone: "ok" | "error"; text: string } | null) => void;
}

function UserRow({ user: u, self, open, busy, onToggle, act, onMessage }: UserRowProps) {
    const t = useTranslations();
  const isAdminUser = u.role === "admin";
  const [sessions, setSessions] = useState<UserSession[] | null>(null);
  const [banReason, setBanReason] = useState("");
  const [banLength, setBanLength] = useState(1);
  const [confirmEmail, setConfirmEmail] = useState("");

  const loadSessions = useCallback(async () => {
    const res = await authClient.admin.listUserSessions({ userId: u.id });
    setSessions(
      ((res.data?.sessions ?? []) as unknown[]).map((s) => {
        const r = s as Record<string, unknown>;
        return {
          token: String(r.token ?? ""),
          userAgent: typeof r.userAgent === "string" ? r.userAgent : null,
          ipAddress: typeof r.ipAddress === "string" ? r.ipAddress : null,
          createdAt: r.createdAt,
          expiresAt: r.expiresAt,
        };
      }),
    );
  }, [u.id]);
  useEffect(() => {
    if (open) void loadSessions();
  }, [open, loadSessions]);

  const panelId = `v2-user-${u.id}`;
  return (
    <li className={admin.row} data-open={open || undefined}>
      <div className={admin.rowHead}>
        <div className={admin.who}>
          <strong>{u.email}</strong>
          <small>
            {u.name ? `${u.name} ` : ""}
            {when(u.createdAt) ? t("가입 {v0}", { v0: when(u.createdAt) }) : ""}
          </small>
        </div>
        <div className={admin.badges}>
          {isAdminUser ? <span data-tone="signal">{t('관리자')}</span> : null}
          {u.banned ? <span data-tone="danger">{t('이용 정지')}{u.banExpires ? ` ~${when(u.banExpires)}` : ""}</span> : null}
          {u.twoFactorEnabled ? <span data-tone="live">{t('2단계 인증')}</span> : null}
          {!u.emailVerified ? <span>{t('이메일 미인증')}</span> : null}
          {self ? <span>{t('내 계정')}</span> : null}
        </div>
        <Button variant="ghost" aria-expanded={open} aria-controls={panelId} onClick={onToggle}>
          {open ? t("닫기") : t("관리")}
        </Button>
      </div>

      {open ? (
        <div id={panelId} className={admin.panel}>
          <section aria-label={t('권한')}>
            <h3>{t('권한')}</h3>
            {self ? (
              <p className={admin.muted}>{t('내 계정의 권한은 여기서 바꿀 수 없습니다.')}</p>
            ) : (
              <Button
                variant={isAdminUser ? "quiet" : "ghost"}
                disabled={busy}
                onClick={() => {
                  const next = isAdminUser ? "user" : "admin";
                  if (!window.confirm(t("{v0} 계정을 {v1}할까요?", { v0: u.email, v1: next === "admin" ? t("관리자로 지정") : t("관리자에서 해제") }))) return;
                  void act(
                    () => authClient.admin.setRole({ userId: u.id, role: next }),
                    next === "admin" ? t("관리자로 지정했습니다.") : t("관리자 권한을 해제했습니다."),
                    t("권한을 바꾸지 못했습니다."),
                  );
                }}
              >
                {isAdminUser ? t("관리자 해제") : t("관리자 지정")}
              </Button>
            )}
          </section>

          <section aria-label={t('이용 정지')}>
            <h3>{t('이용 정지')}</h3>
            {u.banned ? (
              <>
                <p className={admin.muted}>
                  {t("사유:")}{" "}{u.banReason || t("기재 안 됨")} · {u.banExpires ? t("{v0}까지", { v0: when(u.banExpires, true) }) : t("기한 없음")}
                </p>
                <Button
                  variant="ghost"
                  disabled={busy}
                  onClick={() =>
                    void act(() => authClient.admin.unbanUser({ userId: u.id }), t("이용 정지를 해제했습니다."), t("정지를 해제하지 못했습니다."))
                  }
                >
                  {t("정지 해제")}</Button>
              </>
            ) : self || isAdminUser ? (
              <p className={admin.muted}>{self ? t("내 계정은 정지할 수 없습니다.") : t("관리자는 권한을 먼저 해제해야 정지할 수 있습니다.")}</p>
            ) : (
              <form
                className={admin.inlineForm}
                onSubmit={(e) => {
                  e.preventDefault();
                  const length = BAN_DURATIONS[banLength]!;
                  if (!window.confirm(t("{v0} 계정을 {v1} 동안 정지할까요? 로그인한 기기에서 모두 로그아웃됩니다.", { v0: u.email, v1: length.label }))) return;
                  void act(
                    () =>
                      authClient.admin.banUser({
                        userId: u.id,
                        banReason: banReason.trim() || undefined,
                        ...(length.seconds ? { banExpiresIn: length.seconds } : {}),
                      }),
                    t("이용을 정지했습니다."),
                    t("정지하지 못했습니다."),
                  );
                }}
              >
                <label className={admin.grow}>
                  <span>{t('사유')}</span>
                  <input value={banReason} maxLength={200} onChange={(e) => setBanReason(e.target.value)} placeholder={t('예: 자동화된 대량 조회')} />
                </label>
                <label className={admin.inline}>
                  <span>{t('기간')}</span>
                  <select value={banLength} onChange={(e) => setBanLength(Number(e.target.value))}>
                    {BAN_DURATIONS.map((d, i) => (
                      <option key={d.label} value={i}>
                        {t(d.label)}
                      </option>
                    ))}
                  </select>
                </label>
                <Button type="submit" variant="quiet" disabled={busy}>
                  {t("정지")}</Button>
              </form>
            )}
          </section>

          <section aria-label={t('로그인한 기기')}>
            <h3>{t('로그인한 기기')}{sessions ? <small>{sessions.length}{t("대")}</small> : null}</h3>
            {sessions === null ? (
              <p className={admin.muted}>{t('불러오는 중…')}</p>
            ) : sessions.length === 0 ? (
              <p className={admin.muted}>{t('로그인한 기기가 없습니다.')}</p>
            ) : (
              <>
                <ul className={admin.sessions}>
                  {sessions.map((s) => (
                    <li key={s.token}>
                      <span>{device(s.userAgent)}</span>
                      <small>
                        {s.ipAddress ?? ""} {when(s.createdAt, true) ? t("로그인 {v0}", { v0: when(s.createdAt, true) }) : ""}
                      </small>
                      <Button
                        variant="quiet"
                        disabled={busy}
                        onClick={() =>
                          void act(
                            async () => {
                              const res = await authClient.admin.revokeUserSession({ sessionToken: s.token });
                              await loadSessions();
                              return res;
                            },
                            t("해당 기기를 로그아웃했습니다."),
                            t("로그아웃하지 못했습니다."),
                          )
                        }
                      >
                        {t('로그아웃')}</Button>
                    </li>
                  ))}
                </ul>
                <Button
                  variant="ghost"
                  disabled={busy}
                  onClick={() => {
                    if (!window.confirm(t("{v0} 계정의 모든 기기를 로그아웃할까요?", { v0: u.email }))) return;
                    void act(
                      async () => {
                        const res = await authClient.admin.revokeUserSessions({ userId: u.id });
                        await loadSessions();
                        return res;
                      },
                      t("모든 기기를 로그아웃했습니다."),
                      t("로그아웃하지 못했습니다."),
                    );
                  }}
                >
                  {t("모든 기기 로그아웃")}</Button>
              </>
            )}
          </section>

          <section aria-label={t('회원 삭제')} className={admin.danger}>
            <h3>{t('회원 삭제')}</h3>
            {self || isAdminUser ? (
              <p className={admin.muted}>{self ? t("내 계정은 내 계정 화면에서 탈퇴할 수 있습니다.") : t("관리자는 권한을 먼저 해제해야 삭제할 수 있습니다.")}</p>
            ) : (
              <form
                className={admin.inlineForm}
                onSubmit={(e) => {
                  e.preventDefault();
                  if (confirmEmail.trim().toLowerCase() !== u.email.toLowerCase()) {
                    onMessage({ tone: "error", text: t("확인을 위해 이메일을 정확히 입력하세요.") });
                    return;
                  }
                  void act(
                    () => authClient.admin.removeUser({ userId: u.id }),
                    t("{v0} 계정과 즐겨찾기, 검색 기록, 저장한 비교를 삭제했습니다.", { v0: u.email }),
                    t("삭제하지 못했습니다."),
                  );
                }}
              >
                <label className={admin.grow}>
                  <span>{t('계정과 즐겨찾기, 검색 기록, 저장한 비교가 모두 지워지고 되돌릴 수 없습니다. 확인을 위해 이메일을 입력하세요.')}</span>
                  <input value={confirmEmail} onChange={(e) => setConfirmEmail(e.target.value)} autoComplete="off" placeholder={u.email} />
                </label>
                <Button type="submit" variant="quiet" disabled={busy}>
                  {t("삭제")}</Button>
              </form>
            )}
          </section>
        </div>
      ) : null}
    </li>
  );
}
