export interface LinkedAccount {
  id: string;
  providerId: string;
  accountId: string;
  createdAt?: Date | string;
}

export interface LinkingValidationResult {
  allowed: boolean;
  reason?: string;
}

const ALWAYS_ALLOWED_PROVIDERS = new Set(["google", "discord"]);

/**
 * Protocol rule: Implicit linking is strictly disabled.
 * All social account links must be explicitly authenticated.
 */
export function isImplicitLinkingAllowed(): false {
  return false;
}

/**
 * Checks if an OAuth provider is allowed for account linking.
 */
export function isProviderAllowedForLinking(
  providerId: string,
  kakaoEnabled = false,
): boolean {
  const normalized = providerId.toLowerCase();
  if (ALWAYS_ALLOWED_PROVIDERS.has(normalized)) return true;
  return normalized === "kakao" && kakaoEnabled;
}

/**
 * Safeguard against linking accounts with mismatched email addresses.
 * Prevents account takeover attacks where an external OAuth account with a different
 * email is linked to an existing user.
 */
export function validateSocialLinkingAttempt(
  currentEmail: string,
  providerEmail: string,
): LinkingValidationResult {
  const normCurrent = currentEmail.trim().toLowerCase();
  const normProvider = providerEmail.trim().toLowerCase();

  if (!normCurrent || !normProvider) {
    return { allowed: false, reason: "INVALID_EMAIL" };
  }

  if (normCurrent !== normProvider) {
    return {
      allowed: false,
      reason: "DIFFERENT_EMAIL_LINKING_FORBIDDEN",
    };
  }

  return { allowed: true };
}

/**
 * Safeguard against unlinking the user's final authentication method.
 * Users must retain at least one way to authenticate (e.g. password or another social provider).
 */
export function canUnlinkAccount(
  accounts: readonly LinkedAccount[],
  accountIdToUnlink: string,
  hasPassword = true,
): LinkingValidationResult {
  const accountExists = accounts.some((a) => a.id === accountIdToUnlink);
  if (!accountExists) {
    return { allowed: false, reason: "ACCOUNT_NOT_FOUND" };
  }

  // If user has no password and only one linked account, unlinking it would leave them stranded
  if (!hasPassword && accounts.length <= 1) {
    return {
      allowed: false,
      reason: "CANNOT_UNLINK_FINAL_AUTHENTICATION_METHOD",
    };
  }

  // If total linked accounts <= 1 and no other method is configured
  if (accounts.length <= 1 && !hasPassword) {
    return {
      allowed: false,
      reason: "CANNOT_UNLINK_FINAL_AUTHENTICATION_METHOD",
    };
  }

  return { allowed: true };
}
