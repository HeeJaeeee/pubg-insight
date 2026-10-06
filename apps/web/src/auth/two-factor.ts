export interface TwoFactorPolicy {
  enabled: boolean;
  issuer: string;
  totp: {
    period: number;
    digits: 6 | 8;
  };
  backupCodes: {
    amount: number;
    length: number;
    storeBackupCodes: "encrypted";
  };
  maximumFailedAttempts: number;
  lockoutDurationSeconds: number;
}

export function buildTwoFactorPolicy(): TwoFactorPolicy {
  return {
    enabled: true,
    issuer: "PUBG Insight",
    totp: {
      period: 30,
      digits: 6,
    },
    backupCodes: {
      amount: 10,
      length: 10,
      storeBackupCodes: "encrypted",
    },
    maximumFailedAttempts: 5,
    lockoutDurationSeconds: 300,
  };
}

export function buildTwoFactorPluginOptions() {
  const policy = buildTwoFactorPolicy();
  return {
    issuer: policy.issuer,
    totpOptions: {
      period: policy.totp.period,
      digits: policy.totp.digits,
    },
    backupCodeOptions: {
      amount: policy.backupCodes.amount,
      length: policy.backupCodes.length,
      storeBackupCodes: policy.backupCodes.storeBackupCodes,
    },
  };
}

export function isTwoFactorRequiredForRole(role: string): boolean {
  return role.trim().toLowerCase() === "admin";
}

export function validateTotpCodeFormat(code: string): boolean {
  const trimmed = code.trim();
  return /^\d{6}$/.test(trimmed);
}

export function calculateTwoFactorLockout(failedCount: number): {
  locked: boolean;
  retryAfterSeconds: number;
} {
  if (failedCount >= 5) {
    return {
      locked: true,
      retryAfterSeconds: 300,
    };
  }
  return {
    locked: false,
    retryAfterSeconds: 0,
  };
}
