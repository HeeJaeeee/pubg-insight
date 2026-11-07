import { maintenanceRefusal } from "@/maintenance/guard";
import { readAuthConfig } from "@/auth/config";
import { isPasswordCompromised } from "@/auth/password-breach";
import { getAuth } from "@/auth/server";

/**
 * Adds a first password to a social-login account (Better Auth `setPassword` is server-only).
 * A password is what Better Auth's two-factor plugin verifies before enrolling TOTP, so this is
 * the path for an OAuth-only administrator to turn on 2FA.
 *
 * - Requires the caller's own session (Better Auth checks it against the database).
 * - Same-origin only: the session cookie alone must not be enough (CSRF).
 * - Refuses accounts that already have a password (`PASSWORD_ALREADY_SET`).
 * - Applies the same length limits and Have I Been Pwned check as sign-up / change-password.
 */
const MIN_PASSWORD = 15;
const MAX_PASSWORD = 128;
const NO_STORE = { "Cache-Control": "no-store" };

function reject(status: number, code: string): Response {
  return Response.json({ code }, { status, headers: NO_STORE });
}

function sameOrigin(request: Request, allowed: string[]): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return false;
  return allowed.some((o) => {
    try {
      return new URL(o).origin === origin;
    } catch {
      return false;
    }
  });
}

export async function POST(request: Request) {
  const refused = await maintenanceRefusal(request);
  if (refused) return refused;
  let config: ReturnType<typeof readAuthConfig>;
  try {
    config = readAuthConfig();
  } catch {
    return reject(503, "AUTH_UNAVAILABLE");
  }
  if (!sameOrigin(request, [config.url, ...config.trustedOrigins])) return reject(403, "ORIGIN_REJECTED");
  if (!request.headers.get("content-type")?.includes("application/json")) return reject(415, "JSON_REQUIRED");

  let newPassword: unknown;
  try {
    newPassword = ((await request.json()) as { newPassword?: unknown }).newPassword;
  } catch {
    return reject(400, "INVALID_BODY");
  }
  if (typeof newPassword !== "string") return reject(400, "INVALID_BODY");
  if (newPassword.length < MIN_PASSWORD) return reject(400, "PASSWORD_TOO_SHORT");
  if (newPassword.length > MAX_PASSWORD) return reject(400, "PASSWORD_TOO_LONG");

  const auth = getAuth();
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) return reject(401, "UNAUTHORIZED");

  if (process.env.HIBP_ENABLED !== "false") {
    try {
      if (await isPasswordCompromised(newPassword)) return reject(400, "PASSWORD_COMPROMISED");
    } catch {
      return reject(503, "PASSWORD_CHECK_UNAVAILABLE");
    }
  }

  try {
    await auth.api.setPassword({ body: { newPassword }, headers: request.headers });
  } catch (error) {
    const code = (error as { body?: { code?: string } })?.body?.code;
    if (code === "PASSWORD_ALREADY_SET") return reject(409, code);
    if (code === "PASSWORD_TOO_SHORT" || code === "PASSWORD_TOO_LONG") return reject(400, code);
    const status = (error as { statusCode?: number })?.statusCode;
    if (status === 401) return reject(401, "UNAUTHORIZED");
    return reject(500, "SET_PASSWORD_FAILED");
  }
  return Response.json({ status: true }, { headers: NO_STORE });
}
