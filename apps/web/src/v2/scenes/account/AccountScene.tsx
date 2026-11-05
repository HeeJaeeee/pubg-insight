"use client";
import { useTranslations } from "@/i18n/useTranslations";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@/i18n/navigation";
import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from "react";

import {
  clearHistory,
  favoritesQueryOptions,
  historyQueryOptions,
  preferencesQueryOptions,
  removeFavorite,
  updatePreferences,
} from "@/api/account";
import { comparisonsQueryOptions, deleteSavedComparison } from "@/api/comparison";
import { accountQueryKeys } from "@/api/queryKeys";
import { authClient } from "@/auth/client";
import { canUnlinkAccount, isProviderAllowedForLinking } from "@/auth/linking";
import { ProviderLogo, type OAuthProvider } from "@/ui/auth/ProviderLogo";
import { playerPath, V2_ROUTES } from "@/v2/data/paths";
import { resetTour } from "@/v2/tour/tour";
import { Button, Label } from "@/v2/foundation/primitives";
import { platformOption } from "@/v2/shell/platforms";
import { ArchiveBlock, RankHistoryBlock } from "@/v2/scenes/account/MemberArchive";
import styles from "@/v2/scenes/account/account.module.css";
import { fetchPlayerSummary } from "@/api/product";
import { PlatformSelect } from "@/v2/shell/PlatformSelect";
import { useRouter } from "@/i18n/navigation";
import { useLocale } from "next-intl";
import { localePath } from "@/i18n/navigation";

const PROVIDER_NAME: Record<string, string> = { google: "Google", discord: "Discord", kakao: "카카오", credential: "이메일·비밀번호" };
const MIN_PASSWORD = 15;

type SessionRow = { id: string; token: string; userAgent: string | null; ipAddress: string | null; createdAt: unknown; current: boolean };
type AccountRow = { id: string; providerId: string; accountId: string };
type Me = {
  id: string;
  name: string;
  email: string;
  emailVerified: boolean;
  createdAt: unknown;
  role: string;
  twoFactorEnabled: boolean;
  termsVersion: string | null;
  termsAcceptedAt: unknown;
};

function when(value: unknown, locale = "ko"): string {
  if (!value) return "—";
  const d = new Date(value as string);
  return Number.isNaN(d.getTime()) ? "—" : d.toLocaleString(locale, { timeZone: "Asia/Seoul", year: "numeric", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" });
}

/** "Chrome (Windows)" from a User-Agent (display only). */
function device(ua: string | null, translate: (text: string) => string = (text) => text): string {
  if (!ua) return translate("알 수 없는 기기");
  const browser = /Edg\//.test(ua) ? "Edge" : /Chrome\//.test(ua) ? "Chrome" : /Firefox\//.test(ua) ? "Firefox" : /Safari\//.test(ua) ? "Safari" : translate("브라우저");
  const os = /Windows/.test(ua) ? "Windows" : /Android/.test(ua) ? "Android" : /iPhone|iPad/.test(ua) ? "iOS" : /Mac OS X/.test(ua) ? "macOS" : /Linux/.test(ua) ? "Linux" : "";
  return os ? `${browser} (${os})` : browser;
}

function Block({ id, title, eyebrow, children, action }: { id: string; title: string; eyebrow: string; children: ReactNode; action?: ReactNode }) {
  return (
    <section id={id} className={styles.block} aria-labelledby={`${id}-title`}>
      <header className={styles.blockHead}>
        <div>
          <h2 id={`${id}-title`} className={styles.blockTitle}>
            {title}
          </h2>
        </div>
        {action}
      </header>
      {children}
    </section>
  );
}

function Message({ tone = "info", children }: { tone?: "info" | "error" | "success"; children: ReactNode }) {
  return (
    <p className={styles.message} data-tone={tone} role={tone === "error" ? "alert" : "status"}>
      {children}
    </p>
  );
}

function PasswordInput({ label, value, onChange, autoComplete = "current-password" }: { label: string; value: string; onChange: (v: string) => void; autoComplete?: string }) {
    const t = useTranslations();
  return (
    <label className={styles.inline}>
      <span>{t(label)}</span>
      <input type="password" value={value} onChange={(e) => onChange(e.target.value)} autoComplete={autoComplete} maxLength={128} />
    </label>
  );
}

const SECTIONS = [
  ["profile", "프로필"],
  ["players", "내 플레이어"],
  ["archive", "경기 자동 보관"],
  ["rank", "랭크 변화"],
  ["comparisons", "저장한 비교"],
  ["security", "보안"],
  ["connections", "로그인 연결"],
  ["privacy", "개인정보"],
  ["delete", "회원 탈퇴"],
] as const;

export function AccountScene() {
    const locale = useLocale();
    const t = useTranslations();
  const router = useRouter();
  const queryClient = useQueryClient();
  // Kakao is always offered in v2 (see AuthKit SOCIAL_PROVIDERS)
  const kakaoEnabled = true;
  const [me, setMe] = useState<Me | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [sessions, setSessions] = useState<SessionRow[]>([]);
  const [accounts, setAccounts] = useState<AccountRow[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ section: string; tone: "error" | "success"; text: string } | null>(null);

  const signedIn = Boolean(me);
  const preferences = useQuery(preferencesQueryOptions({ enabled: signedIn }));
  const favorites = useQuery(favoritesQueryOptions({ enabled: signedIn }));
  const history = useQuery(historyQueryOptions({ enabled: signedIn }));
  const comparisons = useQuery(comparisonsQueryOptions({ enabled: signedIn }));

  const load = useCallback(async () => {
    const res = await authClient.getSession();
    if (!res.data?.session) {
      router.replace(`${V2_ROUTES.login}?next=${encodeURIComponent(V2_ROUTES.account)}`);
      return;
    }
    const u = res.data.user as unknown as Record<string, unknown>;
    setMe({
      id: String(u.id),
      name: String(u.name ?? ""),
      email: String(u.email ?? ""),
      emailVerified: Boolean(u.emailVerified),
      createdAt: u.createdAt,
      role: String(u.role ?? "user"),
      twoFactorEnabled: Boolean(u.twoFactorEnabled),
      termsVersion: typeof u.termsVersion === "string" ? u.termsVersion : null,
      termsAcceptedAt: u.termsAcceptedAt,
    });
    const currentId = res.data.session.id;
    const [s, a] = await Promise.all([authClient.listSessions(), authClient.listAccounts()]);
    const rows = (s.data ?? []).map((x) => ({
      id: x.id,
      token: x.token,
      userAgent: x.userAgent ?? null,
      ipAddress: x.ipAddress ?? null,
      createdAt: x.createdAt,
      current: x.id === currentId,
    }));
    // The session list lives in a separate Redis index that can be missing for an existing login (older or
    // trimmed index): the device you are on is always signed in, so it must always be listed.
    const here = res.data.session;
    if (!rows.some((r) => r.current)) {
      rows.unshift({ id: here.id, token: here.token, userAgent: here.userAgent ?? null, ipAddress: here.ipAddress ?? null, createdAt: here.createdAt, current: true });
    }
    setSessions(rows);
    setAccounts((a.data ?? []).map((x) => ({ id: x.id, providerId: x.providerId, accountId: x.accountId })));
    setLoaded(true);
  }, [router]);

  useEffect(() => {
    load().catch(() => setLoaded(true));
  }, [load]);

  const run = async (section: string, task: () => Promise<string | void>, failure: string) => {
    setBusy(section);
    setNotice(null);
    try {
      const ok = await task();
      if (ok) setNotice({ section, tone: "success", text: ok });
    } catch (e) {
      setNotice({ section, tone: "error", text: e instanceof Error && e.message.startsWith("!") ? e.message.slice(1) : failure });
    } finally {
      setBusy(null);
    }
  };
  const fail = (text: string): never => {
    throw new Error(`!${text}`);
  };
  const noticeFor = (section: string) => (notice?.section === section ? <Message tone={notice.tone}>{t(notice.text)}</Message> : null);

  /* ---------------------------------------------------------------- mutations */
  const invalidate = (key: readonly unknown[]) => queryClient.invalidateQueries({ queryKey: key });
  const removeFav = useMutation({ mutationFn: (f: { platform: string; accountId: string }) => removeFavorite(f.platform, f.accountId), onSuccess: () => invalidate(accountQueryKeys.favorites()) });
  const clearHist = useMutation({ mutationFn: clearHistory, onSuccess: () => invalidate(accountQueryKeys.history()) });
  const clearDefault = useMutation({
    mutationFn: () => updatePreferences({ theme_mode: preferences.data?.theme_mode ?? "system", default_player: null }),
    onSuccess: () => invalidate(accountQueryKeys.preferences()),
  });
  const deleteComparison = useMutation({ mutationFn: deleteSavedComparison, onSuccess: () => invalidate(accountQueryKeys.comparisons()) });

  /* ------------------------------------------------------- default player */
  const [defPlatform, setDefPlatform] = useState("steam");
  const [defName, setDefName] = useState("");
  const [defEditing, setDefEditing] = useState(false);
  const saveDefault = async () => {
    const nickname = defName.trim();
    if (!nickname) fail(t("닉네임을 입력하세요."));
    let accountId: string | null | undefined;
    try {
      accountId = (await fetchPlayerSummary(defPlatform, nickname)).account_id;
    } catch {
      fail(t("플레이어를 찾을 수 없습니다. 플랫폼과 닉네임을 확인하세요."));
    }
    if (!accountId) fail(t("플레이어를 찾을 수 없습니다. 플랫폼과 닉네임을 확인하세요."));
    await updatePreferences({ theme_mode: preferences.data?.theme_mode ?? "system", default_player: { platform: defPlatform, account_id: accountId! } });
    await invalidate(accountQueryKeys.preferences());
    setDefName("");
    setDefEditing(false);
    return t("{v0}을(를) 기본 플레이어로 등록했습니다.", { v0: nickname });
  };

  /* ------------------------------------------------------------------ profile */
  const [name, setName] = useState("");
  useEffect(() => setName(me?.name ?? ""), [me?.name]);

  /* ----------------------------------------------------------------- security */
  const hasPassword = accounts.some((a) => a.providerId === "credential");
  const [pw, setPw] = useState({ current: "", next: "", confirm: "" });
  const [setPwForm, setSetPwForm] = useState({ next: "", confirm: "" });
  const [tfPassword, setTfPassword] = useState("");
  const [tfCode, setTfCode] = useState("");
  const [totpUri, setTotpUri] = useState<string | null>(null);
  const [backupCodes, setBackupCodes] = useState<string[]>([]);
  const totpSecret = totpUri ? new URL(totpUri).searchParams.get("secret") : null;

  /* ------------------------------------------------------------------- delete */
  const [deletePassword, setDeletePassword] = useState("");
  const [deleteConfirm, setDeleteConfirm] = useState("");

  function exportMyData() {
    const data = {
      exported_at: new Date().toISOString(),
      account: me && { name: me.name, email: me.email, email_verified: me.emailVerified, created_at: me.createdAt, terms_version: me.termsVersion, terms_accepted_at: me.termsAcceptedAt, two_factor_enabled: me.twoFactorEnabled },
      login_methods: accounts.map((a) => PROVIDER_NAME[a.providerId] ?? a.providerId),
      sessions: sessions.map((s) => ({ device: device(s.userAgent), user_agent: s.userAgent, ip_address: s.ipAddress, created_at: s.createdAt })),
      preferences: preferences.data ?? null,
      favorites: favorites.data?.items ?? [],
      recent_searches: history.data?.items ?? [],
      saved_comparisons: comparisons.data?.items ?? [],
    };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `pubg-insight-my-data-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  if (!loaded || !me) {
    return (
      <div className={styles.page}>
        <header className={styles.head}>
          <h1 className={styles.title}>{t('내 계정')}</h1>
        </header>
        <div className={styles.layout}>
          <nav className={styles.nav} aria-label={t('계정 메뉴')}>
            <ol>
              {SECTIONS.map(([id, label]) => (
                <li key={id}>
                  <a href={`#${id}`}>{t(label)}</a>
                </li>
              ))}
            </ol>
          </nav>
          <p className={styles.muted} role="status" aria-busy="true">
            {t("계정 정보를 불러오는 중…")}</p>
        </div>
      </div>
    );
  }

  const providers: OAuthProvider[] = ["google", "discord", "kakao"];
  const def = preferences.data?.default_player;
  // the tutorial runs on a player page: the default player, else a favorite, else a recent search
  const tourTarget =
    (def?.player_name ? def : null) ??
    (favorites.data?.items ?? []).find((f) => f.player_name) ??
    (history.data?.items ?? []).find((h) => h.player_name) ??
    null;
  const signOutHere = async () => {
    await authClient.signOut().catch(() => undefined);
    queryClient.clear();
    router.replace("/");
  };

  return (
    <div className={styles.page}>
      <header className={styles.head}>
        <div className={styles.titleRow}>
          <h1 className={styles.title}>{me.name || t('내 계정')}</h1>
          <Button variant="ghost" className={styles.signOut} onClick={signOutHere}>
            {t('로그아웃')}</Button>
        </div>
      </header>

      <div className={styles.layout}>
        <nav className={styles.nav} aria-label={t('계정 메뉴')}>
          <ol>
            {SECTIONS.map(([id, label]) => (
              <li key={id}>
                <a href={`#${id}`}>{t(label)}</a>
              </li>
            ))}
            <li>
              <button
                type="button"
                disabled={!tourTarget}
                onClick={() => {
                  if (!tourTarget?.player_name) return;
                  resetTour();
                  router.push(playerPath(tourTarget.platform, tourTarget.player_name));
                }}
              >
                {t("튜토리얼")}
              </button>
            </li>
          </ol>
          {me.role === "admin" ? (
            <>
              <Link href={V2_ROUTES.adminNotices} className={styles.adminLink}>
                {t('공지사항 관리')}</Link>
              <Link href={V2_ROUTES.adminUsers} className={styles.adminLink}>
                {t("회원 관리")}</Link>
              <Link href={V2_ROUTES.adminPatchNotes} className={styles.adminLink}>
                {t("패치노트 관리")}</Link>
            </>
          ) : null}
        </nav>

        <div className={styles.blocks}>
          {/* --------------------------------------------------------------- profile */}
          <Block id="profile" eyebrow="Profile" title={t('프로필')}>
            <form
              className={styles.row}
              onSubmit={(e: FormEvent) => {
                e.preventDefault();
                void run(
                  "profile",
                  async () => {
                    const trimmed = name.trim();
                    if (!trimmed) fail(t("이름을 입력하세요."));
                    const res = await authClient.updateUser({ name: trimmed });
                    if (res.error) fail(t("이름을 바꾸지 못했습니다."));
                    await load();
                    await invalidate(["auth", "session"]);
                    return t("이름을 바꿨습니다.");
                  },
                  t("이름을 바꾸지 못했습니다."),
                );
              }}
            >
              <label className={styles.inline}>
                <span>{t('이름(닉네임)')}</span>
                <input value={name} onChange={(e) => setName(e.target.value)} maxLength={64} autoComplete="nickname" />
              </label>
              <Button type="submit" variant="ghost" disabled={busy === "profile" || name.trim() === me.name}>
                {t("저장")}</Button>
            </form>
            <dl className={styles.facts}>
              <div>
                <dt>{t('이메일')}</dt>
                <dd>
                  {me.email} {me.emailVerified ? <span className={styles.ok}>{t('인증됨')}</span> : <span className={styles.warn}>{t('미인증')}</span>}
                </dd>
              </div>
              <div>
                <dt>{t('약관 동의')}</dt>
                <dd>
                  <span className="v2-facts">
                  <span>{t("가입")}{" "}{when(me.createdAt, locale)}</span>
                  <span>{t('이용약관')}{' '}{me.termsVersion ?? "—"}</span>
                  <span>{when(me.termsAcceptedAt, locale)} {t("동의")}</span>
                </span>
                </dd>
              </div>
            </dl>
            {noticeFor("profile")}
          </Block>

          {/* --------------------------------------------------------------- players */}
          <Block id="players" eyebrow="Players" title={t('내 플레이어')}>
            <div className={styles.sub}>
              <h3>{t('기본 플레이어')}</h3>
              {def?.player_name ? (
                <div className={styles.item}>
                  <Link href={playerPath(def.platform, def.player_name)}>{def.player_name}</Link>
                  <small>{t(platformOption(def.platform).label)}</small>
                  <Button variant="ghost" onClick={() => setDefEditing((v) => !v)}>
                    {t("변경")}</Button>
                  <Button variant="quiet" onClick={() => clearDefault.mutate()} disabled={clearDefault.isPending}>
                    {t("해제")}</Button>
                </div>
              ) : (
                <p className={styles.muted}>{t('등록하면 홈 화면에서 바로 이동할 수 있습니다.')}</p>
              )}
              {!def?.player_name || defEditing ? (
                <form
                  className={styles.defaultForm}
                  onSubmit={(e) => {
                    e.preventDefault();
                    void run("players", saveDefault, t("기본 플레이어를 등록하지 못했습니다."));
                  }}
                >
                  <span className="v2-sr-only" id="v2-default-platform-label">
                    {t('플랫폼')}</span>
                  <PlatformSelect id="v2-default-platform" labelId="v2-default-platform-label" value={defPlatform} onChange={setDefPlatform} />
                  <label className="v2-sr-only" htmlFor="v2-default-name">
                    {t("기본 플레이어 닉네임")}</label>
                  <input
                    id="v2-default-name"
                    value={defName}
                    onChange={(e) => setDefName(e.target.value)}
                    placeholder={t('PUBG 닉네임')}
                    autoComplete="off"
                    spellCheck={false}
                    maxLength={64}
                  />
                  <Button type="submit" variant="primary" disabled={busy === "players"}>
                    {t("등록")}</Button>
                </form>
              ) : null}
              {noticeFor("players")}
            </div>
            <div className={styles.sub}>
              <h3>{t('즐겨찾기')}{favorites.data?.items?.length ? <small>{t("{v0}명", { v0: (favorites.data.items ?? []).length })}</small> : null}</h3>
              {favorites.data?.items?.length ? (
                <ul className={styles.list}>
                  {(favorites.data.items ?? []).map((f) => (
                    <li key={`${f.platform}:${f.account_id}`} className={styles.item}>
                      {f.player_name ? <Link href={playerPath(f.platform, f.player_name)}>{f.player_name}</Link> : <span>{f.account_id}</span>}
                      <small>{t(platformOption(f.platform).label)}</small>
                      <Button variant="quiet" onClick={() => removeFav.mutate({ platform: f.platform, accountId: f.account_id })} disabled={removeFav.isPending} aria-label={t("{v0} 즐겨찾기 해제", { v0: f.player_name ?? f.account_id })}>
                        {t("해제")}</Button>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className={styles.muted}>{favorites.isLoading ? t('불러오는 중…') : t("즐겨찾기한 플레이어가 없습니다.")}</p>
              )}
            </div>
            <div className={styles.sub}>
              <h3>
                {t("최근 검색")}{" "}<small>{t('최근 20건')}</small>
              </h3>
              {history.data?.items?.length ? (
                <>
                  <ul className={styles.chips}>
                    {(history.data.items ?? []).map((h) => (
                      <li key={`${h.platform}:${h.account_id}`}>
                        {h.player_name ? <Link href={playerPath(h.platform, h.player_name)}>{h.player_name}</Link> : <span>{h.account_id}</span>}
                      </li>
                    ))}
                  </ul>
                  <Button variant="ghost" onClick={() => clearHist.mutate()} disabled={clearHist.isPending}>
                    {t("최근 검색 모두 지우기")}</Button>
                </>
              ) : (
                <p className={styles.muted}>{history.isLoading ? t('불러오는 중…') : t("최근 검색 기록이 없습니다.")}</p>
              )}
            </div>
          </Block>

          <ArchiveBlock enabled={signedIn} />
          <RankHistoryBlock enabled={signedIn} />

          {/* ----------------------------------------------------------- comparisons */}
          <Block id="comparisons" eyebrow="Saved" title={t('저장한 비교')}>
            {comparisons.data?.items?.length ? (
              <ul className={styles.list}>
                {(comparisons.data.items ?? []).map((c) => (
                  <li key={c.comparison_id} className={styles.item}>
                    <span>{t(c.title)}</span>
                    <small>
                      <span className="v2-facts">
                          <span>{c.comparison_kind === "weapon" ? t("무기 비교") : t("파츠 비교")} {t("{v0}개", { v0: c.item_ids.length })}</span>
                          <span>{c.player_name ?? c.account_id}</span>
                          <span>{when(c.updated_at, locale)}</span>
                        </span>
                    </small>
                    <Button variant="quiet" onClick={() => deleteComparison.mutate(c.comparison_id)} disabled={deleteComparison.isPending} aria-label={t("{v0} 삭제", { v0: c.title })}>
                      {t("삭제")}</Button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className={styles.muted}>{comparisons.isLoading ? t('불러오는 중…') : t("저장한 비교가 없습니다. 최대 20개까지 저장할 수 있습니다.")}</p>
            )}
          </Block>

          {/* -------------------------------------------------------------- security */}
          <Block id="security" eyebrow="Security" title={t('보안')}>
            {hasPassword ? (
              <form
                className={styles.sub}
                onSubmit={(e: FormEvent) => {
                  e.preventDefault();
                  void run(
                    "password",
                    async () => {
                      if (pw.next.length < MIN_PASSWORD) fail(t("새 비밀번호는 {v0}자 이상이어야 합니다.", { v0: MIN_PASSWORD }));
                      if (pw.next !== pw.confirm) fail(t("새 비밀번호가 서로 다릅니다."));
                      const res = await authClient.changePassword({ currentPassword: pw.current, newPassword: pw.next, revokeOtherSessions: true });
                      if (res.error) fail((res.error as { code?: string }).code === "PASSWORD_COMPROMISED" ? t("유출된 적이 있는 비밀번호입니다. 다른 비밀번호를 쓰세요.") : t("현재 비밀번호를 확인하세요."));
                      setPw({ current: "", next: "", confirm: "" });
                      await load();
                      return t("비밀번호를 바꿨습니다. 다른 기기는 로그아웃되었습니다.");
                    },
                    t("비밀번호를 바꾸지 못했습니다."),
                  );
                }}
              >
                <h3>{t('비밀번호 변경')}</h3>
                <div className={styles.grid3}>
                  <PasswordInput label={t('현재 비밀번호')} value={pw.current} onChange={(v) => setPw({ ...pw, current: v })} />
                  <PasswordInput label={t('새 비밀번호')} value={pw.next} onChange={(v) => setPw({ ...pw, next: v })} autoComplete="new-password" />
                  <PasswordInput label={t('새 비밀번호 확인')} value={pw.confirm} onChange={(v) => setPw({ ...pw, confirm: v })} autoComplete="new-password" />
                </div>
                <Button type="submit" variant="ghost" disabled={busy === "password"}>
                  {t('비밀번호 바꾸기')}</Button>
                {noticeFor("password")}
              </form>
            ) : null}

            <div className={styles.sub}>
              <h3>
                {t('2단계 인증')}<small>{me.twoFactorEnabled ? t("사용 중") : t("사용 안 함")}</small>
              </h3>
              {!hasPassword ? (
                <form
                  className={styles.sub}
                  onSubmit={(e: FormEvent) => {
                    e.preventDefault();
                    void run(
                      "setpw",
                      async () => {
                        if (setPwForm.next.length < MIN_PASSWORD) fail(t("비밀번호는 {v0}자 이상이어야 합니다.", { v0: MIN_PASSWORD }));
                        if (setPwForm.next !== setPwForm.confirm) fail(t("비밀번호가 서로 다릅니다."));
                        const res = await fetch("/api/account/set-password", {
                          method: "POST",
                          headers: { "content-type": "application/json" },
                          credentials: "same-origin",
                          body: JSON.stringify({ newPassword: setPwForm.next }),
                        });
                        if (!res.ok) {
                          const code = ((await res.json().catch(() => ({}))) as { code?: string }).code;
                          if (code === "PASSWORD_COMPROMISED") fail(t("유출된 적이 있는 비밀번호입니다. 다른 비밀번호를 쓰세요."));
                          if (code === "PASSWORD_ALREADY_SET") fail(t("이미 비밀번호가 설정되어 있습니다."));
                          if (code === "UNAUTHORIZED") fail(t("다시 로그인한 뒤 시도하세요."));
                          fail(t("비밀번호를 설정하지 못했습니다."));
                        }
                        setSetPwForm({ next: "", confirm: "" });
                        await load();
                        return t("비밀번호를 설정했습니다. 이제 아래에서 2단계 인증을 켤 수 있습니다.");
                      },
                      t("비밀번호를 설정하지 못했습니다."),
                    );
                  }}
                >
                  <p className={styles.muted}>
                    {t("2단계 인증을 쓰려면 먼저 비밀번호를 설정하세요. 설정한 뒤에도 지금처럼 소셜 로그인을 쓸 수 있고, 이메일과 비밀번호로 로그인하면 인증 코드를 한 번 더 확인합니다.")}</p>
                  <div className={styles.grid3}>
                    <PasswordInput label={t('새 비밀번호')} value={setPwForm.next} onChange={(v) => setSetPwForm({ ...setPwForm, next: v })} autoComplete="new-password" />
                    <PasswordInput label={t('새 비밀번호 확인')} value={setPwForm.confirm} onChange={(v) => setSetPwForm({ ...setPwForm, confirm: v })} autoComplete="new-password" />
                  </div>
                  <Button type="submit" variant="ghost" disabled={busy === "setpw"}>
                    {t("비밀번호 설정")}</Button>
                  {noticeFor("setpw")}
                </form>
              ) : totpUri ? (
                <form
                  className={styles.sub}
                  onSubmit={(e: FormEvent) => {
                    e.preventDefault();
                    void run(
                      "2fa",
                      async () => {
                        const res = await authClient.twoFactor.verifyTotp({ code: tfCode.trim() });
                        if (res.error) fail(t("인증 코드가 올바르지 않거나 만료되었습니다."));
                        setTotpUri(null);
                        setTfCode("");
                        await load();
                        return t("2단계 인증을 켰습니다.");
                      },
                      t("인증 코드를 확인하지 못했습니다."),
                    );
                  }}
                >
                  <p className={styles.muted}>{t('인증 앱(Google Authenticator 등)에 아래 키를 직접 입력하거나 설정 주소를 추가한 뒤, 표시된 6자리 코드를 입력하세요.')}</p>
                  <dl className={styles.facts}>
                    <div>
                      <dt>{t('설정 키')}</dt>
                      <dd className={styles.code}>{totpSecret}</dd>
                    </div>
                    <div>
                      <dt>{t('설정 주소')}</dt>
                      <dd className={styles.code}>{totpUri}</dd>
                    </div>
                  </dl>
                  <label className={styles.inline}>
                    <span>{t('인증 코드')}</span>
                    <input value={tfCode} onChange={(e) => setTfCode(e.target.value)} inputMode="numeric" autoComplete="one-time-code" maxLength={6} />
                  </label>
                  <Button type="submit" variant="ghost" disabled={busy === "2fa"}>
                    {t("확인하고 켜기")}</Button>
                </form>
              ) : (
                <div className={styles.sub}>
                  <PasswordInput label={t('현재 비밀번호')} value={tfPassword} onChange={setTfPassword} />
                  <div className={styles.actions}>
                    {me.twoFactorEnabled ? (
                      <>
                        <Button
                          variant="ghost"
                          disabled={busy === "2fa"}
                          onClick={() =>
                            run(
                              "2fa",
                              async () => {
                                const res = await authClient.twoFactor.generateBackupCodes({ password: tfPassword });
                                if (res.error || !res.data?.backupCodes) fail(t("현재 비밀번호를 확인하세요."));
                                setBackupCodes(res.data!.backupCodes);
                                setTfPassword("");
                                return t("새 복구 코드를 만들었습니다. 이전 코드는 더 이상 쓸 수 없습니다.");
                              },
                              t("복구 코드를 만들지 못했습니다."),
                            )
                          }
                        >
                          {t("복구 코드 새로 만들기")}</Button>
                        <Button
                          variant="quiet"
                          disabled={busy === "2fa"}
                          onClick={() =>
                            run(
                              "2fa",
                              async () => {
                                const res = await authClient.twoFactor.disable({ password: tfPassword });
                                if (res.error) fail(t("현재 비밀번호를 확인하세요."));
                                setTfPassword("");
                                setBackupCodes([]);
                                await load();
                                return t("2단계 인증을 껐습니다.");
                              },
                              t("2단계 인증을 끄지 못했습니다."),
                            )
                          }
                        >
                          {t("2단계 인증 끄기")}</Button>
                      </>
                    ) : (
                      <Button
                        variant="ghost"
                        disabled={busy === "2fa"}
                        onClick={() =>
                          run(
                            "2fa",
                            async () => {
                              const res = await authClient.twoFactor.enable({ password: tfPassword });
                              const data = res.data;
                              if (res.error || !data || data.method !== "totp") return fail(t("현재 비밀번호를 확인하세요."));
                              setTotpUri(data.totpURI);
                              setBackupCodes(data.backupCodes);
                              setTfPassword("");
                            },
                            t("2단계 인증 설정을 시작하지 못했습니다."),
                          )
                        }
                      >
                        {t("2단계 인증 켜기")}</Button>
                    )}
                  </div>
                </div>
              )}
              {backupCodes.length ? (
                <div className={styles.sub}>
                  <p className={styles.muted}>{t('복구 코드를 안전한 곳에 보관하세요. 이 화면을 벗어나면 다시 볼 수 없으며, 각 코드는 한 번만 쓸 수 있습니다.')}</p>
                  <ul className={styles.codes}>
                    {backupCodes.map((c) => (
                      <li key={c} className={styles.code}>
                        {c}
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
              {noticeFor("2fa")}
            </div>

            <div className={styles.sub}>
              <h3>
                {t('로그인한 기기')}<small>{t("{v0}개 기기", { v0: sessions.length })}</small>
              </h3>
              <ul className={styles.list}>
                {sessions.map((s) => (
                  <li key={s.id} className={styles.item}>
                    <span title={s.userAgent ?? undefined}>
                      {device(s.userAgent, t)} {s.current ? <span className={styles.ok}>{t('현재 기기')}</span> : null}
                    </span>
                    <small>
                      <span className="v2-facts">
                          <span>{s.ipAddress ?? t("IP 미상")}</span>
                          <span>{when(s.createdAt, locale)}</span>
                        </span>
                    </small>
                    {!s.current ? (
                      <Button
                        variant="quiet"
                        disabled={busy === "sessions"}
                        onClick={() =>
                          run(
                            "sessions",
                            async () => {
                              await authClient.revokeSession({ token: s.token });
                              await load();
                              return t("해당 기기를 로그아웃했습니다.");
                            },
                            t("로그아웃하지 못했습니다."),
                          )
                        }
                      >
                        {t('로그아웃')}</Button>
                    ) : null}
                  </li>
                ))}
              </ul>
              <div className={styles.actions}>
                {sessions.length > 1 ? (
                  <Button
                    variant="ghost"
                    disabled={busy === "sessions"}
                    onClick={() =>
                      run(
                        "sessions",
                        async () => {
                          await authClient.revokeOtherSessions();
                          await load();
                          return t("다른 기기에서 모두 로그아웃했습니다.");
                        },
                        t("로그아웃하지 못했습니다."),
                      )
                    }
                  >
                    {t("다른 기기 모두 로그아웃")}</Button>
                ) : null}
                <Button variant="quiet" onClick={signOutHere}>
                  {t("이 기기에서 로그아웃")}</Button>
              </div>
              {noticeFor("sessions")}
            </div>
          </Block>

          {/* ----------------------------------------------------------- connections */}
          <Block id="connections" eyebrow="Connections" title={t('로그인 연결')}>
            <ul className={styles.list}>
              {hasPassword ? (
                <li className={styles.item}>
                  <span>{t('이메일·비밀번호')}</span>
                  <small>{me.email}</small>
                </li>
              ) : null}
              {providers.map((p) => {
                const linked = accounts.find((a) => a.providerId === p);
                const unlink = linked ? canUnlinkAccount(accounts, linked.id, hasPassword) : null;
                return (
                  <li key={p} className={styles.item}>
                    <span className={styles.provider}>
                      <ProviderLogo provider={p} size={18} />
                      {t(PROVIDER_NAME[p])}
                    </span>
                    <small>{linked ? t("연결됨") : t("연결 안 됨")}</small>
                    {linked ? (
                      <Button
                        variant="quiet"
                        disabled={busy === "connections" || !unlink?.allowed}
                        title={unlink?.allowed ? undefined : t("마지막 로그인 수단은 해제할 수 없습니다.")}
                        onClick={() =>
                          run(
                            "connections",
                            async () => {
                              const res = await authClient.unlinkAccount({ accountId: linked.id });
                              if (res.error) fail(t("연결을 해제하지 못했습니다."));
                              await load();
                              return t("{v0} 연결을 해제했습니다.", { v0: t(PROVIDER_NAME[p]) });
                            },
                            t("연결을 해제하지 못했습니다."),
                          )
                        }
                      >
                        {t("연결 해제")}</Button>
                    ) : (
                      <Button
                        variant="ghost"
                        disabled={busy === "connections" || !isProviderAllowedForLinking(p, kakaoEnabled)}
                        onClick={() =>
                          run(
                            "connections",
                            async () => {
                              await authClient.linkSocial({ provider: p, callbackURL: localePath(`${V2_ROUTES.account}#connections`, locale) });
                            },
                            t("연결을 시작하지 못했습니다."),
                          )
                        }
                        aria-label={t("{v0} 연결하기", { v0: t(PROVIDER_NAME[p]) })}
                      >
                        {t("연결하기")}</Button>
                    )}
                  </li>
                );
              })}
            </ul>
            <p className={styles.muted}>{t('같은 이메일을 쓰는 소셜 계정만 연결할 수 있습니다. 마지막 로그인 수단은 해제할 수 없습니다.')}</p>
            {noticeFor("connections")}
          </Block>

          {/* --------------------------------------------------------------- privacy */}
          <Block id="privacy" eyebrow="Privacy" title={t('개인정보')}>
            <p className={styles.muted}>
              {t("저장된 내 정보(계정, 로그인 기기, 즐겨찾기, 최근 검색, 저장한 비교)를 파일로 내려받아 열람할 수 있습니다. 정정·삭제·처리정지 요구와 처리 내용은")}{" "}
              <Link href={V2_ROUTES.privacy} className={styles.link}>
                {t('개인정보 처리방침')}</Link>
              {t("을 확인하세요.")}</p>
            <div className={styles.actions}>
              <Button variant="ghost" onClick={exportMyData}>
                {t("내 정보 내려받기(JSON)")}</Button>
            </div>
          </Block>

          {/* ---------------------------------------------------------------- delete */}
          <Block id="delete" eyebrow="Delete Account" title={t('회원 탈퇴')}>
            <p className={styles.muted}>
              {t("탈퇴하면 계정, 로그인 연결, 즐겨찾기, 최근 검색, 저장한 비교가 즉시 삭제되며 되돌릴 수 없습니다. 장애 복구용 백업에 남은 정보는 최대 5주 안에 순환 삭제됩니다. PUBG 공개 전적은 계정과 관계없이 계속 조회됩니다.")}</p>
            <form
              className={styles.sub}
              onSubmit={(e: FormEvent) => {
                e.preventDefault();
                void run(
                  "delete",
                  async () => {
                    if (deleteConfirm.trim() !== t("탈퇴")) fail(t("확인란에 '탈퇴'를 입력하세요."));
                    const res = await authClient.deleteUser(hasPassword ? { password: deletePassword } : {});
                    if (res.error) fail(hasPassword ? t("비밀번호를 확인하세요.") : t("보안을 위해 다시 로그인한 직후에 탈퇴할 수 있습니다."));
                    queryClient.clear();
                    router.replace("/");
                  },
                  t("탈퇴를 처리하지 못했습니다."),
                );
              }}
            >
              <div className={styles.grid3}>
                {hasPassword ? <PasswordInput label={t('비밀번호')} value={deletePassword} onChange={setDeletePassword} /> : null}
                <label className={styles.inline}>
                  <span>{t('확인을 위해 &apos;탈퇴&apos; 입력')}</span>
                  <input value={deleteConfirm} onChange={(e) => setDeleteConfirm(e.target.value)} autoComplete="off" />
                </label>
              </div>
              <div className={styles.actions}>
                <button type="submit" className={styles.danger} disabled={busy === "delete"}>
                  {t('회원 탈퇴')}</button>
              </div>
              {noticeFor("delete")}
            </form>
          </Block>
        </div>
      </div>
    </div>
  );
}
