"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useRouter, localePath } from "@/i18n/navigation";
import { useCallback } from "react";

import { authClient } from "@/auth/client";
import { TERMS_VERSION } from "@/legal/versions";
import { safeNextPath, V2_ROUTES } from "@/v2/data/paths";

/** Consent check on the client (mirrors auth/consent.ts hasCurrentConsent). */
export function hasCurrentConsent(user: { termsVersion?: unknown; ageConfirmed?: unknown } | null | undefined): boolean {
  return Boolean(user && user.termsVersion === TERMS_VERSION && user.ageConfirmed === true);
}

/** Where to go after a successful sign-in: the consent gate first when terms are not accepted. */
export function useAfterSignIn() {
  const router = useRouter();
  const queryClient = useQueryClient();
  return useCallback(
    async (next: string | null) => {
      await queryClient.invalidateQueries({ queryKey: ["auth", "session"] });
      const session = await authClient.getSession().catch(() => null);
      const dest = safeNextPath(next);
      if (!hasCurrentConsent(session?.data?.user as Record<string, unknown> | undefined)) {
        router.replace(`${V2_ROUTES.welcome}?next=${encodeURIComponent(dest)}`);
        return;
      }
      router.replace(dest);
    },
    [queryClient, router],
  );
}

/** Social sign-in lands on the consent gate, which forwards to `next` once terms are accepted. */
export function socialCallbackURL(next: string | null, locale = "ko"): string {
  return localePath(`${V2_ROUTES.welcome}?next=${encodeURIComponent(safeNextPath(next))}`, locale);
}
