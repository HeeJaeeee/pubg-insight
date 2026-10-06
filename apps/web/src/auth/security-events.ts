export type SecurityEventType =
  | "AUTH_LOGIN_SUCCESS"
  | "AUTH_LOGIN_FAILURE"
  | "AUTH_LOCKOUT"
  | "AUTH_RISK_ELEVATED"
  | "AUTH_PASSWORD_RESET_REQUESTED"
  | "AUTH_ACCOUNT_DELETED"
  | "AUTH_SESSION_REVOKED";

export interface SecurityEvent {
  type: SecurityEventType;
  timestamp: string;
  ip?: string;
  userAgent?: string;
  accountBucket?: string;
  detail?: Record<string, unknown>;
}

const sensitiveSecurityKey = /(?:password|passwd|secret|token|cookie|authorization|api[_-]?key|apikey|dsn|database[_-]?url|redis[_-]?url|connection[_-]?string)/i;
const credentialUri = /\b([a-z][a-z0-9+.-]*:\/\/)([^/@\s]+)@/gi;

export function redactSecurityDetail(value: unknown, key?: string): unknown {
  if (key && sensitiveSecurityKey.test(key)) {
    return "[REDACTED]";
  }
  if (Array.isArray(value)) {
    return value.map((item) => redactSecurityDetail(item));
  }
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>).map(([entryKey, entryValue]) => [
        entryKey,
        redactSecurityDetail(entryValue, entryKey),
      ]),
    );
  }
  if (typeof value === "string") {
    return value.replace(credentialUri, "$1[REDACTED]@");
  }
  return value;
}

export function logSecurityEvent(event: SecurityEvent): void {
  // Structured JSON audit logging without credential leaks
  const logLine = JSON.stringify({
    ...event,
    detail: redactSecurityDetail(event.detail),
    severity: event.type.includes("LOCKOUT") || event.type.includes("ELEVATED") ? "WARN" : "INFO",
  });

  if (event.type.includes("LOCKOUT") || event.type.includes("ELEVATED")) {
    console.warn(`[SECURITY_EVENT] ${logLine}`);
  } else {
    console.info(`[SECURITY_EVENT] ${logLine}`);
  }
}
