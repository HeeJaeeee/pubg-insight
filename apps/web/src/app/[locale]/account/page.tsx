"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, useCallback, useRef } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { authClient } from "@/auth/client";
import { canUnlinkAccount, isProviderAllowedForLinking } from "@/auth/linking";
import {
  clearHistory,
  favoritesQueryOptions,
  historyQueryOptions,
  preferencesQueryOptions,
  removeFavorite,
  updatePreferences,
} from "@/api/account";
import {
  comparisonsQueryOptions,
  deleteSavedComparison,
} from "@/api/comparison";
import { accountQueryKeys } from "@/api/queryKeys";
import {
  AccountManagementView,
  FavoritePlayers,
  PersistedPlayerSettings,
  RecentPlayerHistory,
  SavedComparisonLibrary,
  type AdminManagedUserItem,
  type LinkedAccountItem,
  type SessionItem,
} from "@/ui";
import { SecondaryShell } from "@/ui/navigation";
import accountStyles from "@/ui/account/account.module.css";

export default function AccountPage() {
  const router = useRouter();
  const kakaoEnabled = process.env.NEXT_PUBLIC_KAKAO_ENABLED === "true";
  const queryClient = useQueryClient();
  const [isLoading, setIsLoading] = useState(false);
  const [userEmail, setUserEmail] = useState<string | undefined>();
  const [sessions, setSessions] = useState<SessionItem[]>([]);
  const sessionTokensRef = useRef<Map<string, string>>(new Map());
  const [linkedAccounts, setLinkedAccounts] = useState<LinkedAccountItem[]>([
    { provider: "google", email: null, connected: false },
    { provider: "discord", email: null, connected: false },
    ...(kakaoEnabled
      ? [{ provider: "kakao", email: null, connected: false } satisfies LinkedAccountItem]
      : []),
  ]);
  const [twoFactorEnabled, setTwoFactorEnabled] = useState(false);
  const [hasPasswordAuth, setHasPasswordAuth] = useState(false);
  const [twoFactorSetupUri, setTwoFactorSetupUri] = useState<string | undefined>();
  const [twoFactorError, setTwoFactorError] = useState<string | undefined>();
  const [deleteError, setDeleteError] = useState<string | undefined>();
  const [backupCodes, setBackupCodes] = useState<string[]>([]);
  const [role, setRole] = useState("user");
  const [currentUserId, setCurrentUserId] = useState<string | undefined>();
  const [adminUsers, setAdminUsers] = useState<AdminManagedUserItem[]>([]);
  const [adminError, setAdminError] = useState<string | undefined>();

  const preferencesQuery = useQuery(preferencesQueryOptions());
  const favoritesQuery = useQuery(favoritesQueryOptions());
  const historyQuery = useQuery(historyQueryOptions());
  const comparisonsQuery = useQuery(comparisonsQueryOptions());

  const themeMutation = useMutation({
    mutationFn: async (theme: "system" | "light" | "dark") => {
      await updatePreferences({
        theme_mode: theme,
        default_player: preferencesQuery.data?.default_player
          ? {
              platform: preferencesQuery.data.default_player.platform,
              account_id: preferencesQuery.data.default_player.account_id,
            }
          : null,
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: accountQueryKeys.preferences() });
    },
  });

  const clearDefaultMutation = useMutation({
    mutationFn: async () => {
      await updatePreferences({
        theme_mode: preferencesQuery.data?.theme_mode ?? "system",
        default_player: null,
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: accountQueryKeys.preferences() });
    },
  });

  const removeFavoriteMutation = useMutation({
    mutationFn: async ({ platform, accountId }: { platform: string; accountId: string }) => {
      await removeFavorite(platform, accountId);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: accountQueryKeys.favorites() });
    },
  });

  const clearHistoryMutation = useMutation({
    mutationFn: async () => {
      await clearHistory();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: accountQueryKeys.history() });
    },
  });

  const deleteComparisonMutation = useMutation({
    mutationFn: (comparisonId: string) => deleteSavedComparison(comparisonId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: accountQueryKeys.comparisons() });
    },
  });

  const loadAccountData = useCallback(async () => {
    setIsLoading(true);
    try {
      const sessionRes = await authClient.getSession();
      if (!sessionRes.data?.session) {
        router.push("/login");
        return;
      }

      const currentSessionId = sessionRes.data.session.id;
      const user = sessionRes.data.user;
      const userRole = (user as { role?: string }).role || "user";
      const userTwoFactorEnabled = Boolean(
        (user as { twoFactorEnabled?: boolean }).twoFactorEnabled,
      );
      setCurrentUserId(user.id);
      setUserEmail(user.email);
      setRole(userRole);
      setTwoFactorEnabled(userTwoFactorEnabled);

      const sessionsRes = await authClient.listSessions();
      if (sessionsRes.data) {
        sessionTokensRef.current = new Map(
          sessionsRes.data.map((session) => [session.id, session.token]),
        );
        setSessions(
          sessionsRes.data.map((s) => ({
            id: s.id,
            userAgent: s.userAgent || undefined,
            ipAddress: s.ipAddress || undefined,
            isCurrent: s.id === currentSessionId,
          })),
        );
      } else {
        sessionTokensRef.current.clear();
      }

      const accountsRes = await authClient.listAccounts();
      if (accountsRes.data) {
        const accountMethods = accountsRes.data.map((account) => ({
          id: account.id,
          providerId: account.providerId,
          accountId: account.accountId,
        }));
        const hasPassword = accountMethods.some(
          (account) => account.providerId === "credential",
        );
        setHasPasswordAuth(hasPassword);
        const googleAccount = accountsRes.data.find((a) => a.providerId === "google");
        const discordAccount = accountsRes.data.find((a) => a.providerId === "discord");
        const kakaoAccount = accountsRes.data.find((a) => a.providerId === "kakao");
        const canUnlink = (account: { id: string } | undefined) =>
          account
            ? canUnlinkAccount(accountMethods, account.id, hasPassword).allowed
            : undefined;

        setLinkedAccounts([
          {
            provider: "google",
            email: googleAccount ? (user.email || null) : null,
            connected: Boolean(googleAccount),
            accountId: googleAccount?.id,
            canUnlink: canUnlink(googleAccount),
          },
          {
            provider: "discord",
            email: discordAccount ? (user.email || null) : null,
            connected: Boolean(discordAccount),
            accountId: discordAccount?.id,
            canUnlink: canUnlink(discordAccount),
          },
          ...(kakaoEnabled || kakaoAccount
            ? [
                {
                  provider: "kakao",
                  email: kakaoAccount ? (user.email || null) : null,
                  connected: Boolean(kakaoAccount),
                  accountId: kakaoAccount?.id,
                  canUnlink: canUnlink(kakaoAccount),
                } satisfies LinkedAccountItem,
              ]
            : []),
        ]);
      }

      if (userRole === "admin" && userTwoFactorEnabled) {
        setAdminError(undefined);
        try {
          const usersRes = await authClient.admin.listUsers({
            query: {
              limit: 25,
              sortBy: "createdAt",
              sortDirection: "desc",
            },
          });

          if (usersRes.error || !usersRes.data) {
            setAdminUsers([]);
            setAdminError("사용자 목록을 불러오지 못했습니다.");
          } else {
            setAdminUsers(
              usersRes.data.users.map((managedUser) => ({
                id: managedUser.id,
                name: managedUser.name,
                email: managedUser.email,
                role: managedUser.role || "user",
                twoFactorEnabled: Boolean(
                  (managedUser as { twoFactorEnabled?: boolean }).twoFactorEnabled,
                ),
              })),
            );
          }
        } catch {
          setAdminUsers([]);
          setAdminError("사용자 목록을 불러오지 못했습니다.");
        }
      } else {
        setAdminUsers([]);
        setAdminError(undefined);
      }
    } catch {
      // Fallback
    } finally {
      setIsLoading(false);
    }
  }, [router]);

  useEffect(() => {
    loadAccountData();
  }, [loadAccountData]);

  const handleRevokeSession = async (sessionId: string) => {
    const sessionToken = sessionTokensRef.current.get(sessionId);
    if (!sessionToken) return;

    setIsLoading(true);
    try {
      await authClient.revokeSession({ token: sessionToken });
      await loadAccountData();
    } finally {
      setIsLoading(false);
    }
  };

  const handleRevokeOtherSessions = async () => {
    setIsLoading(true);
    try {
      await authClient.revokeOtherSessions();
      await loadAccountData();
    } finally {
      setIsLoading(false);
    }
  };

  const handleSignOut = async () => {
    setIsLoading(true);
    try {
      await authClient.signOut();
      queryClient.clear();
      router.replace("/login");
    } finally {
      setIsLoading(false);
    }
  };

  const handleLinkProvider = async (provider: string) => {
    if (!isProviderAllowedForLinking(provider, kakaoEnabled)) return;

    setIsLoading(true);
    try {
      await authClient.linkSocial({
        provider,
        callbackURL: "/account",
      });
    } finally {
      setIsLoading(false);
    }
  };

  const handleUnlinkProvider = async (provider: string) => {
    setIsLoading(true);
    try {
      const accountsRes = await authClient.listAccounts();
      if (!accountsRes.data) return;

      const accountMethods = accountsRes.data.map((account) => ({
        id: account.id,
        providerId: account.providerId,
        accountId: account.accountId,
      }));
      const target = accountMethods.find((account) => account.providerId === provider);
      if (!target) return;

      const hasPassword = accountMethods.some(
        (account) => account.providerId === "credential",
      );
      const unlinkDecision = canUnlinkAccount(accountMethods, target.id, hasPassword);
      if (!unlinkDecision.allowed) {
        await loadAccountData();
        return;
      }

      await authClient.unlinkAccount({
        accountId: target.id,
      });
      await loadAccountData();
    } finally {
      setIsLoading(false);
    }
  };

  const handleBeginTwoFactor = async (password: string) => {
    setIsLoading(true);
    setTwoFactorError(undefined);
    try {
      const res = await authClient.twoFactor.enable({ password });
      if (res.error || res.data?.method !== "totp") {
        setTwoFactorError("현재 비밀번호를 확인하고 다시 시도해 주세요.");
        return;
      }

      setTwoFactorSetupUri(res.data.totpURI);
      setBackupCodes(res.data.backupCodes);
    } catch {
      setTwoFactorError("2단계 인증 설정을 시작하지 못했습니다. 다시 시도해 주세요.");
    } finally {
      setIsLoading(false);
    }
  };

  const handleVerifyTwoFactor = async (code: string) => {
    setIsLoading(true);
    setTwoFactorError(undefined);
    try {
      const res = await authClient.twoFactor.verifyTotp({ code });
      if (res.error) {
        setTwoFactorError("인증 코드가 올바르지 않거나 만료되었습니다.");
        return;
      }

      setTwoFactorSetupUri(undefined);
      await loadAccountData();
    } catch {
      setTwoFactorError("인증 코드 확인 중 오류가 발생했습니다.");
    } finally {
      setIsLoading(false);
    }
  };

  const handleDisableTwoFactor = async (password: string) => {
    setIsLoading(true);
    setTwoFactorError(undefined);
    try {
      const res = await authClient.twoFactor.disable({ password });
      if (res.error) {
        setTwoFactorError("현재 비밀번호를 확인하고 다시 시도해 주세요.");
        return;
      }

      setTwoFactorSetupUri(undefined);
      setBackupCodes([]);
      await loadAccountData();
    } catch {
      setTwoFactorError("2단계 인증을 비활성화하지 못했습니다. 다시 시도해 주세요.");
    } finally {
      setIsLoading(false);
    }
  };

  const handleRegenerateBackupCodes = async (password: string) => {
    setIsLoading(true);
    setTwoFactorError(undefined);
    try {
      const res = await authClient.twoFactor.generateBackupCodes({ password });
      if (res.error || !res.data?.backupCodes) {
        setTwoFactorError("현재 비밀번호를 확인하고 다시 시도해 주세요.");
        return;
      }

      setBackupCodes(res.data.backupCodes);
    } catch {
      setTwoFactorError("복구 코드를 다시 만들지 못했습니다. 다시 시도해 주세요.");
    } finally {
      setIsLoading(false);
    }
  };

  const handleAdminSetRole = async (
    userId: string,
    nextRole: "user" | "admin",
  ) => {
    if (role !== "admin" || !twoFactorEnabled || userId === currentUserId) return;

    setIsLoading(true);
    setAdminError(undefined);
    try {
      const res = await authClient.admin.setRole({
        userId,
        role: nextRole,
      });
      if (res.error) {
        setAdminError("사용자 역할을 변경하지 못했습니다.");
        return;
      }

      await loadAccountData();
    } catch {
      setAdminError("사용자 역할을 변경하지 못했습니다.");
    } finally {
      setIsLoading(false);
    }
  };

  const handleDeleteAccount = async (password?: string) => {
    setIsLoading(true);
    setDeleteError(undefined);
    try {
      const res = await authClient.deleteUser(
        password ? { password } : {},
      );
      if (res.error) {
        setDeleteError(
          hasPasswordAuth
            ? "현재 비밀번호를 확인하고 다시 시도해 주세요."
            : "현재 로그인 세션으로 계정을 확인할 수 없습니다. 다시 로그인한 뒤 시도해 주세요.",
        );
        return;
      }

      queryClient.clear();
      router.push("/");
    } catch {
      setDeleteError("계정을 삭제하지 못했습니다. 다시 시도해 주세요.");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <SecondaryShell layout="account">
      <header className={accountStyles.accountIdentityHeader}>
        <span className={accountStyles.accountIdentityBadge}>
          PUBG INSIGHT OPERATOR
        </span>
        <h1 className={accountStyles.accountIdentityTitle}>
          {userEmail || "계정 관리"}
        </h1>
        <div className={accountStyles.accountIdentityStatusLine}>
          <span className={accountStyles.accountIdentityRole}>
            {role === "admin" ? "관리자 (ADMIN)" : "대원 계정 (MEMBER)"}
          </span>
          {twoFactorEnabled ? (
            <span className={accountStyles.accountIdentitySecurityBadge}>
              2단계 인증 보호됨
            </span>
          ) : null}
        </div>
      </header>

      <PersistedPlayerSettings
        preferences={preferencesQuery.data}
        isLoading={
          preferencesQuery.isLoading ||
          themeMutation.isPending ||
          clearDefaultMutation.isPending
        }
        onThemeChange={(theme) => themeMutation.mutate(theme)}
        onClearDefaultPlayer={() => clearDefaultMutation.mutate()}
      />

      <FavoritePlayers
        favorites={favoritesQuery.data}
        isLoading={favoritesQuery.isLoading || removeFavoriteMutation.isPending}
        onRemoveFavorite={(platform, accountId) =>
          removeFavoriteMutation.mutate({ platform, accountId })
        }
      />

      <RecentPlayerHistory
        history={historyQuery.data}
        isLoading={historyQuery.isLoading || clearHistoryMutation.isPending}
        onClearHistory={() => clearHistoryMutation.mutate()}
      />

      <SavedComparisonLibrary
        comparisons={comparisonsQuery.data}
        isLoading={comparisonsQuery.isLoading || deleteComparisonMutation.isPending}
        error={
          comparisonsQuery.error instanceof Error
            ? comparisonsQuery.error.message
            : deleteComparisonMutation.error instanceof Error
              ? deleteComparisonMutation.error.message
              : null
        }
        onDelete={(comparisonId) => deleteComparisonMutation.mutate(comparisonId)}
      />

      <AccountManagementView
        sessions={sessions}
        linkedAccounts={linkedAccounts}
        twoFactorEnabled={twoFactorEnabled}
        hasPasswordAuth={hasPasswordAuth}
        twoFactorSetupUri={twoFactorSetupUri}
        twoFactorError={twoFactorError}
        backupCodes={backupCodes}
        role={role}
        currentUserId={currentUserId}
        adminUsers={adminUsers}
        adminError={adminError}
        onRevokeSession={handleRevokeSession}
        onRevokeOtherSessions={handleRevokeOtherSessions}
        onSignOut={handleSignOut}
        onLinkProvider={handleLinkProvider}
        onUnlinkProvider={handleUnlinkProvider}
        onBeginTwoFactor={handleBeginTwoFactor}
        onVerifyTwoFactor={handleVerifyTwoFactor}
        onDisableTwoFactor={handleDisableTwoFactor}
        onRegenerateBackupCodes={handleRegenerateBackupCodes}
        onAdminSetRole={handleAdminSetRole}
        onDeleteAccount={handleDeleteAccount}
        deleteError={deleteError}
        isLoading={isLoading}
      />
    </SecondaryShell>
  );
}
