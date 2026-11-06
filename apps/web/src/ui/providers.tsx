"use client";

import { Theme } from "@astryxdesign/core/theme";
import type { ThemeMode } from "@astryxdesign/core/theme";
import { neutralTheme } from "@astryxdesign/theme-neutral/built";
import { QueryClient, QueryClientProvider, useQuery } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";
import { useAuthSession } from "@/api/authQuery";
import { preferencesQueryOptions } from "@/api/account";
import { HumanVerification } from "@/ui/HumanVerification";
import { LoginPrompt } from "@/v2/shell/LoginPrompt";

export interface UIProviderProps {
  children: ReactNode;
  /** Deterministic tests/stories may force light/dark. */
  mode?: ThemeMode;
  /** Server-resolved account preference used until the persisted query hydrates. */
  initialMode?: ThemeMode;
}

function PersistedThemeContainer({
  forcedMode,
  initialMode,
  children,
}: {
  forcedMode?: ThemeMode;
  initialMode?: ThemeMode;
  children: ReactNode;
}) {
  const sessionQuery = useAuthSession();
  const isAuthenticated = Boolean(sessionQuery.data?.session);
  const preferencesQuery = useQuery(
    preferencesQueryOptions({ enabled: isAuthenticated })
  );

  const activeMode: ThemeMode =
    forcedMode !== undefined
      ? forcedMode
      : (preferencesQuery.data?.theme_mode as ThemeMode | undefined) ??
        initialMode ??
        "system";

  return (
    <Theme theme={neutralTheme} mode={activeMode}>
      {children}
    </Theme>
  );
}

export function UIProvider({ children, mode, initialMode }: UIProviderProps) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            retry: false,
          },
        },
      })
  );

  return (
    <QueryClientProvider client={queryClient}>
      <PersistedThemeContainer forcedMode={mode} initialMode={initialMode}>
        {children}
        <HumanVerification />
        <LoginPrompt />
      </PersistedThemeContainer>
    </QueryClientProvider>
  );
}

UIProvider.displayName = "UIProvider";
