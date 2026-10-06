import type { HibpChecker } from "@/auth/hibp";

export interface PasswordBreachChecker {
  check(password: string): Promise<{ compromised: boolean; remoteUnavailable?: boolean }>;
}

export type PasswordPolicyResult = {
  accepted: boolean;
  reason?: "too_short" | "too_long" | "compromised";
  remoteUnavailable?: boolean;
};

export async function checkPasswordPolicy(
  password: string,
  checker: PasswordBreachChecker | HibpChecker,
  options: { localCompromisedPasswords?: ReadonlySet<string> } = {},
): Promise<PasswordPolicyResult> {
  if (password.length < 15) return { accepted: false, reason: "too_short" };
  if (password.length > 128) return { accepted: false, reason: "too_long" };
  if (options.localCompromisedPasswords?.has(password)) {
    return { accepted: false, reason: "compromised" };
  }
  const result = await checker.check(password);
  if (result.compromised) return { accepted: false, reason: "compromised" };
  return { accepted: true, ...(result.remoteUnavailable ? { remoteUnavailable: true } : {}) };
}
