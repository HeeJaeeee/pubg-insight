"use client";
import { useTranslations } from "@/i18n/useTranslations";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";

import { authClient } from "@/auth/client";
import { ResetPasswordView, type ResetPasswordMode } from "@/ui";
import { SecondaryShell } from "@/ui/navigation";
import {
  TurnstileWidget,
  buildTurnstileFetchOptions,
} from "@/app/[locale]/(auth)/turnstile-widget";

function ResetPasswordContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const token = searchParams.get("token");

  const [mode, setMode] = useState<ResetPasswordMode>(token ? "confirm" : "request");
  const [errorMessage, setErrorMessage] = useState<string | undefined>();
  const [isLoading, setIsLoading] = useState(false);
  const [turnstileRequired, setTurnstileRequired] = useState(false);
  const [turnstileToken, setTurnstileToken] = useState<string | undefined>();
  const [turnstileResetKey, setTurnstileResetKey] = useState(0);

  const handleChallengeError = (error: { code?: string } | null | undefined) => {
    if (error?.code === "TURNSTILE_REQUIRED" || error?.code === "TURNSTILE_INVALID") {
      setTurnstileRequired(true);
      setErrorMessage("보안 인증을 완료한 뒤 다시 시도해 주세요.");
      return true;
    }
    if (error?.code === "AUTH_BACKOFF") {
      setErrorMessage("요청이 너무 많습니다. 잠시 후 다시 시도해 주세요.");
      return true;
    }
    return false;
  };

  const handleRequestReset = async (email: string) => {
    setIsLoading(true);
    setErrorMessage(undefined);
    try {
      const res = await authClient.requestPasswordReset(
        {
          email,
          redirectTo: "/reset-password",
        },
        buildTurnstileFetchOptions(turnstileToken),
      );

      if (res.error && handleChallengeError(res.error)) return;

      // Generic success notice regardless of account existence or provider result.
      setMode("requested");
    } catch {
      setErrorMessage("비밀번호 재설정 요청 중 오류가 발생했습니다.");
    } finally {
      if (turnstileToken) {
        setTurnstileToken(undefined);
        setTurnstileResetKey((value) => value + 1);
      }
      setIsLoading(false);
    }
  };

  const handleResetPassword = async (newPassword: string) => {
    if (!token) {
      setMode("expired");
      return;
    }

    setIsLoading(true);
    setErrorMessage(undefined);
    try {
      const res = await authClient.resetPassword({
        newPassword,
        token,
      });

      if (res.error) {
        setMode("expired");
      } else {
        router.push("/login");
      }
    } catch {
      setMode("expired");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <>
      <ResetPasswordView
        mode={mode}
        onRequestReset={handleRequestReset}
        onResetPassword={handleResetPassword}
        onRetry={() => {
          setErrorMessage(undefined);
          setMode("request");
        }}
        errorMessage={errorMessage}
        isLoading={isLoading}
        onNavigateToSignIn={() => router.push("/login")}
      />
      <TurnstileWidget
        required={turnstileRequired}
        resetKey={turnstileResetKey}
        onToken={setTurnstileToken}
      />
    </>
  );
}

export default function ResetPasswordPage() {
    const t = useTranslations();
  return (
    <SecondaryShell layout="auth">
      <Suspense fallback={<div>{t('로딩 중...')}</div>}>
        <ResetPasswordContent />
      </Suspense>
    </SecondaryShell>
  );
}
