import { createHash } from "node:crypto";

import { isAdminActionPermitted } from "@/auth/admin";

const VERDICT_MS = 3_000;
const VERDICT_MAX = 200;
const verdicts = new Map<string, { at: number; admin: boolean }>();

/**
 * Is this request from an administrator with two-factor enabled? Asked of the app's own session endpoint so the
 * rule is the one the admin pages use. Only for requests that carry a session cookie; any failure is "not admin"
 * for that request alone. The verdict is cached briefly per cookie (hash only) because a page view fans out.
 */
export async function isMaintenanceAdmin(
  cookie: string | null,
  fetcher: typeof fetch = fetch,
  now = Date.now(),
  forward: Record<string, string> = {},
): Promise<boolean> {
  if (!cookie || !/session_token/.test(cookie)) return false;
  const key = createHash("sha256").update(cookie).digest("hex");
  const known = verdicts.get(key);
  if (known && now - known.at < VERDICT_MS) return known.admin;
  let admin = false;
  try {
    const response = await fetcher(`http://127.0.0.1:${process.env.PORT || 3000}/api/auth/get-session`, {
      headers: { ...forward, cookie, accept: "application/json" },
      signal: AbortSignal.timeout(2_500),
      cache: "no-store",
    });
    if (response.ok) {
      const body = (await response.json()) as { user?: { role?: string; twoFactorEnabled?: boolean } } | null;
      admin = Boolean(body?.user) && isAdminActionPermitted(body!.user!);
    }
  } catch {
    admin = false;
  }
  if (verdicts.size >= VERDICT_MAX) verdicts.delete(verdicts.keys().next().value as string);
  verdicts.set(key, { at: now, admin });
  return admin;
}

export function resetAdminVerdicts(): void {
  verdicts.clear();
}
