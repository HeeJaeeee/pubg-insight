import type { AuthConfig } from "@/auth/config";

type JsonRecord = Record<string, unknown>;

function isJsonRecord(value: unknown): value is JsonRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Apply project-owned security defaults before Better Auth handles a request.
 * Explicit caller choices are preserved; only omitted defaults are filled.
 */
export function applyAuthRequestPolicy(pathname: string, body?: unknown): unknown {
  if (pathname.includes("impersonate")) {
    throw new Error("Impersonation is strictly prohibited by project security invariants");
  }
  if (!pathname.endsWith("/change-password") || !isJsonRecord(body)) return body;
  if (body.revokeOtherSessions !== undefined) return body;
  return { ...body, revokeOtherSessions: true };
}

/**
 * Validates whether an incoming Origin or Referer matches the configured
 * baseURL or explicitly allowlisted trusted origins.
 * Wildcards, subdomains, and mismatched schemes are rejected.
 */
export function isOriginTrusted(origin: string, config: AuthConfig): boolean {
  if (!origin || typeof origin !== "string" || origin.trim() === "" || origin === "null") {
    return false;
  }

  const trimmed = origin.trim();
  const allowed = new Set([config.url, ...config.trustedOrigins]);
  return allowed.has(trimmed);
}

/**
 * Resolves the client IP address according to deployment trust invariants.
 * In production/parity, trusts only the Apache-overwritten X-Real-IP header.
 * Spoofed user-supplied X-Forwarded-For or other client headers are strictly ignored.
 */
export function resolveClientIp(
  headers: Headers,
  environment: "local" | "parity" | "production" = "local",
): string {
  const xRealIp = headers.get("x-real-ip")?.trim();

  if (environment === "production") {
    if (!xRealIp) {
      throw new Error("Missing trusted proxy X-Real-IP header in production environment");
    }
    return xRealIp;
  }

  if (xRealIp) {
    return xRealIp;
  }

  // Local Fast loopback fallback
  return "127.0.0.1";
}
