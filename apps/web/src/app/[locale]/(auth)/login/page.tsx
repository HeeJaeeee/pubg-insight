"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { authClient } from "@/auth/client";
import { SignInView } from "@/ui";
import { SecondaryShell } from "@/ui/navigation";
import {
  TurnstileWidget,
  buildTurnstileFetchOptions,
} from "@/app/[locale]/(auth)/turnstile-widget";

export default function LoginPage() {
  const router = useRouter();
  const [errorMessage, setErrorMessage] = useState<string | undefined>();
  const [isTwoFactorRequired, setIsTwoFactorRequired] = useState(false);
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
      setErrorMessage("로그인 시도가 너무 많습니다. 잠시 후 다시 시도해 주세요.");
      return true;
    }
    return false;
  };

  const handleSubmit = async ({ email, password }: { email: string; password: string }) => {
    setIsLoading(true);
    setErrorMessage(undefined);
    try {
      const res = await authClient.signIn.email(
        {
          email,
          password,
        },
        buildTurnstileFetchOptions(turnstileToken),
      );

      if (res.error) {
        if (handleChallengeError(res.error)) return;
        if (res.error.message?.toLowerCase().includes("two-factor")) {
          setIsTwoFactorRequired(true);
        } else {
          setErrorMessage("이메일 또는 비밀번호가 올바르지 않습니다.");
        }
      } else if ((res.data as { twoFactorRedirect?: boolean } | null)?.twoFactorRedirect) {
        setIsTwoFactorRequired(true);
      } else {
        router.push("/account");
      }
    } catch {
      setErrorMessage("로그인 처리 중 오류가 발생했습니다. 잠시 후 다시 시도해 주세요.");
    } finally {
      if (turnstileToken) {
        setTurnstileToken(undefined);
        setTurnstileResetKey((value) => value + 1);
      }
      setIsLoading(false);
    }
  };

  const handleOAuth = async (provider: "google" | "discord" | "kakao") => {
    setIsLoading(true);
    try {
      await authClient.signIn.social({
        provider,
        callbackURL: "/account",
      });
    } catch {
      setErrorMessage("소셜 로그인 연결 중 오류가 발생했습니다.");
    } finally {
      setIsLoading(false);
    }
  };

  const handleVerifyTotp = async (code: string) => {
    setIsLoading(true);
    setErrorMessage(undefined);
    try {
      const res = await authClient.twoFactor.verifyTotp({
        code,
      });

      if (res.error) {
        setErrorMessage("인증 코드가 올바르지 않거나 만료되었습니다.");
      } else {
        router.push("/account");
      }
    } catch {
      setErrorMessage("인증 코드 확인 중 오류가 발생했습니다.");
    } finally {
      setIsLoading(false);
    }
  };

  const handleVerifyBackupCode = async (code: string) => {
    setIsLoading(true);
    setErrorMessage(undefined);
    try {
      const res = await authClient.twoFactor.verifyBackupCode({
        code,
      });

      if (res.error) {
        setErrorMessage("복구 코드가 올바르지 않거나 이미 사용되었습니다.");
      } else {
        router.push("/account");
      }
    } catch {
      setErrorMessage("복구 코드 확인 중 오류가 발생했습니다.");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <SecondaryShell layout="auth">
      <SignInView
        onSubmit={handleSubmit}
        onOAuth={handleOAuth}
        kakaoEnabled={process.env.NEXT_PUBLIC_KAKAO_ENABLED === "true"}
        onVerifyTotp={handleVerifyTotp}
        onVerifyBackupCode={handleVerifyBackupCode}
        errorMessage={errorMessage}
        isTwoFactorRequired={isTwoFactorRequired}
        isLoading={isLoading}
        onNavigateToSignUp={() => router.push("/signup")}
        onNavigateToReset={() => router.push("/reset-password")}
      />
      <TurnstileWidget
        required={turnstileRequired}
        resetKey={turnstileResetKey}
        onToken={setTurnstileToken}
      />
    </SecondaryShell>
  );
}
