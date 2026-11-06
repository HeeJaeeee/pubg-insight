import type { RiskLevel } from "@/auth/abuse";

export interface TurnstileVerificationInput {
  token?: string;
  remoteIp?: string;
  secretKey?: string;
  mode?: "test" | "live";
  environment?: "local" | "parity" | "production";
  expectedAction?: string;
  expectedHostname?: string;
}

export interface TurnstileVerificationResult {
  success: boolean;
  error?: string;
}

export interface TurnstileRequirementInput {
  riskLevel: RiskLevel;
  action: "sign-in" | "sign-up" | "password-reset";
}

/**
 * Evaluates whether Cloudflare Turnstile CAPTCHA verification is required.
 * Security Invariant: First normal sign-in (low risk) NEVER requires CAPTCHA.
 * Elevated risk (medium / high) triggers Turnstile challenge.
 */
export function isTurnstileRequired(input: TurnstileRequirementInput): boolean {
  if (input.riskLevel === "low") {
    return false;
  }

  // Medium and high risk require Turnstile challenge
  return true;
}

const CLOUDFLARE_TEST_SECRETS = new Set([
  "1x0000000000000000000000000000000AA",
  "2x0000000000000000000000000000000AA",
  "3x0000000000000000000000000000000AA",
]);

/**
 * Verifies a Cloudflare Turnstile token on the server side.
 * Supports deterministic Cloudflare test tokens in local/parity environments.
 * Strictly forbids test mode, test keys, and client bypasses in production.
 */
export async function verifyTurnstileToken(
  input: TurnstileVerificationInput,
): Promise<TurnstileVerificationResult> {
  const environment = input.environment ?? (process.env.APP_ENV as "local" | "parity" | "production") ?? "local";
  const defaultMode = environment === "production" ? "live" : "test";
  const mode = input.mode ?? (process.env.TURNSTILE_MODE as "test" | "live") ?? defaultMode;

  if (environment === "production" && mode === "test") {
    throw new Error("Turnstile test mode is forbidden in production");
  }

  const secretKey = input.secretKey ?? process.env.TURNSTILE_SECRET_KEY;

  if (environment === "production") {
    if (!secretKey || secretKey.trim() === "") {
      throw new Error("TURNSTILE_SECRET_KEY is required in production");
    }
    if (CLOUDFLARE_TEST_SECRETS.has(secretKey.trim())) {
      throw new Error("Cloudflare test secret key cannot be used in production");
    }
  }

  const token = input.token?.trim();
  if (!token) {
    return {
      success: false,
      error: "MISSING_TURNSTILE_TOKEN",
    };
  }

  // Deterministic test mode (only for local and parity environments)
  if (mode === "test") {
    if (token === "1x00000000000000000000AA") {
      return { success: true };
    }
    return {
      success: false,
      error: "INVALID_TURNSTILE_TOKEN",
    };
  }

  // Live Cloudflare siteverify
  const activeSecret = secretKey ?? process.env.TURNSTILE_SECRET_KEY ?? "";
  try {
    const formData = new URLSearchParams();
    formData.append("secret", activeSecret);
    formData.append("response", token);
    if (input.remoteIp) {
      formData.append("remoteip", input.remoteIp);
    }

    const response = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST",
      signal: AbortSignal.timeout(8_000),
      body: formData,
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
      },
    });

    if (!response.ok) {
      return {
        success: false,
        error: "TURNSTILE_VERIFY_HTTP_ERROR",
      };
    }

    const data = (await response.json()) as { success?: boolean; action?: string; hostname?: string; "error-codes"?: string[] };
    if (data.success && (!input.expectedAction || data.action === input.expectedAction)
      && (!input.expectedHostname || data.hostname === input.expectedHostname)) {
      return { success: true };
    }

    return {
      success: false,
      error: "INVALID_TURNSTILE_TOKEN",
    };
  } catch (error) {
    return {
      success: false,
      error: `TURNSTILE_NETWORK_ERROR: ${error instanceof Error ? error.message : String(error)}`,
    };
  }
}
