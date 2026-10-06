"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { authClient } from "@/auth/client";
import { SignUpView } from "@/ui";
import { SecondaryShell } from "@/ui/navigation";
import {
  TurnstileWidget,
  buildTurnstileFetchOptions,
} from "@/app/[locale]/(auth)/turnstile-widget";

export default function SignUpPage() {
  const router = useRouter();
  const [errorMessage, setErrorMessage] = useState<string | undefined>();
  const [isVerificationPending, setIsVerificationPending] = useState(false);
  const [submittedEmail, setSubmittedEmail] = useState<string | undefined>();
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

  const handleSubmit = async ({
    name,
    email,
    password,
    termsVersion,
    ageConfirmed,
  }: {
    name: string;
    email: string;
    password: string;
    termsVersion: string;
    ageConfirmed: true;
  }) => {
    setIsLoading(true);
    setErrorMessage(undefined);
    try {
      const res = await authClient.signUp.email(
        {
          name,
          email,
          password,
          termsVersion,
          ageConfirmed,
        },
        buildTurnstileFetchOptions(turnstileToken),
      );

      if (res.error) {
        if (handleChallengeError(res.error)) return;
        setErrorMessage(res.error.message || "회원가입 처리 중 오류가 발생했습니다.");
      } else {
        setSubmittedEmail(email);
        setIsVerificationPending(true);
      }
    } catch {
      setErrorMessage("회원가입 중 예상치 못한 오류가 발생했습니다.");
    } finally {
      if (turnstileToken) {
        setTurnstileToken(undefined);
        setTurnstileResetKey((value) => value + 1);
      }
      setIsLoading(false);
    }
  };

  return (
    <SecondaryShell layout="auth">
      <SignUpView
        onSubmit={handleSubmit}
        isVerificationPending={isVerificationPending}
        submittedEmail={submittedEmail}
        errorMessage={errorMessage}
        isLoading={isLoading}
        onNavigateToSignIn={() => router.push("/login")}
      />
      <TurnstileWidget
        required={turnstileRequired}
        resetKey={turnstileResetKey}
        onToken={setTurnstileToken}
      />
    </SecondaryShell>
  );
}
