import { toNextJsHandler } from "better-auth/next-js";

import { assertAdminAccess } from "@/auth/admin";
import { readAuthConfig } from "@/auth/config";
import { getAuthRedis } from "@/auth/redis";
import { applyAuthRequestPolicy } from "@/auth/request-policy";
import { getAuth } from "@/auth/server";
import { maintenanceRefusal, MAINTENANCE_CLOSED_AUTH } from "@/maintenance/guard";
import {
  evaluateAuthChallenge,
  recordAuthChallengeOutcome,
  type AuthChallengeAction,
  type AuthChallengeDecision,
} from "@/auth/turnstile-policy";

function getProtectedAuthAction(pathname: string): AuthChallengeAction | undefined {
  if (pathname.endsWith("/sign-in/email")) return "sign-in";
  if (pathname.endsWith("/sign-up/email")) return "sign-up";
  if (pathname.endsWith("/request-password-reset")) return "password-reset";
  return undefined;
}

async function readRequestIdentifier(request: Request): Promise<string | undefined> {
  if (!request.headers.get("content-type")?.includes("application/json")) return undefined;

  try {
    const body = (await request.clone().json()) as { email?: unknown };
    return typeof body.email === "string" ? body.email : undefined;
  } catch {
    return undefined;
  }
}

function isAdminAuthPath(pathname: string): boolean {
  return pathname.includes("/api/auth/admin/");
}

async function enforceAdminTotp(
  request: Request,
  pathname: string,
  auth: ReturnType<typeof getAuth>,
): Promise<Response | undefined> {
  if (!isAdminAuthPath(pathname)) return undefined;

  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) return undefined;

  const user = session.user as {
    id?: string;
    email?: string;
    role?: string;
    twoFactorEnabled?: boolean | null;
  };

  // Preserve Better Auth's own role/permission response for non-admin callers.
  if (user.role?.toLowerCase() !== "admin") return undefined;

  try {
    assertAdminAccess({
      id: user.id,
      email: user.email,
      role: user.role,
      twoFactorEnabled: Boolean(user.twoFactorEnabled),
    });
    return undefined;
  } catch {
    return Response.json(
      {
        code: "ADMIN_TOTP_REQUIRED",
        message: "Administrator two-factor authentication is required.",
      },
      {
        status: 403,
        headers: { "Cache-Control": "no-store" },
      },
    );
  }
}

function deniedChallengeResponse(decision: AuthChallengeDecision): Response {
  const headers = new Headers({ "Cache-Control": "no-store" });
  if (decision.retryAfterSeconds) {
    headers.set("Retry-After", String(decision.retryAfterSeconds));
  }

  return Response.json(
    {
      code: decision.code,
      message:
        decision.code === "AUTH_BACKOFF"
          ? "Authentication is temporarily rate limited."
          : "Security verification is required.",
      ...(decision.retryAfterSeconds
        ? { retryAfterSeconds: decision.retryAfterSeconds }
        : {}),
    },
    {
      status: decision.status ?? 403,
      headers,
    },
  );
}

export async function GET(request: Request) {
  const pathname = new URL(request.url).pathname;
  if (MAINTENANCE_CLOSED_AUTH.test(pathname)) {
    const refused = await maintenanceRefusal(request);
    if (refused) return refused;
  }
  if (pathname.includes("impersonate")) {
    return Response.json(
      { error: "IMPERSONATION_PROHIBITED", message: "Impersonation is strictly prohibited" },
      { status: 403 },
    );
  }

  const auth = getAuth();
  const adminDenial = await enforceAdminTotp(request, pathname, auth);
  if (adminDenial) return adminDenial;

  return toNextJsHandler(auth).GET(request);
}

async function applyPostSecurityDefaults(request: Request): Promise<Request> {
  const pathname = new URL(request.url).pathname;
  if (!pathname.endsWith("/change-password")) return request;
  if (!request.headers.get("content-type")?.includes("application/json")) return request;

  const body = await request.clone().json();
  const securedBody = applyAuthRequestPolicy(pathname, body);
  if (securedBody === body) return request;

  const headers = new Headers(request.headers);
  headers.set("content-type", "application/json");
  return new Request(request.url, {
    method: request.method,
    headers,
    body: JSON.stringify(securedBody),
  });
}

export async function POST(request: Request) {
  const pathname = new URL(request.url).pathname;
  if (MAINTENANCE_CLOSED_AUTH.test(pathname)) {
    const refused = await maintenanceRefusal(request);
    if (refused) return refused;
  }
  if (pathname.includes("impersonate")) {
    return Response.json(
      { error: "IMPERSONATION_PROHIBITED", message: "Impersonation is strictly prohibited" },
      { status: 403 },
    );
  }

  const auth = getAuth();
  const adminDenial = await enforceAdminTotp(request, pathname, auth);
  if (adminDenial) return adminDenial;

  const securedRequest = await applyPostSecurityDefaults(request);
  const action = getProtectedAuthAction(pathname);
  if (!action) {
    return toNextJsHandler(auth).POST(securedRequest);
  }

  const config = readAuthConfig();
  const mode =
    process.env.TURNSTILE_MODE === "test" || process.env.TURNSTILE_MODE === "live"
      ? process.env.TURNSTILE_MODE
      : undefined;

  let decision: AuthChallengeDecision;
  try {
    decision = await evaluateAuthChallenge(
      {
        action,
        identifier: await readRequestIdentifier(securedRequest),
        headers: securedRequest.headers,
        environment: config.environment,
        secret: config.secret,
        token: securedRequest.headers.get("X-Turnstile-Token") ?? undefined,
        turnstileSecretKey: process.env.TURNSTILE_SECRET_KEY,
        turnstileMode: mode,
      },
      {
        redis: getAuthRedis(config.redisUrl),
      },
    );
  } catch {
    return Response.json(
      {
        code: "AUTH_REQUEST_REJECTED",
        message: "Authentication request rejected.",
      },
      {
        status: 403,
        headers: { "Cache-Control": "no-store" },
      },
    );
  }

  if (!decision.allowed) {
    return deniedChallengeResponse(decision);
  }

  const response = await toNextJsHandler(auth).POST(securedRequest);
  await recordAuthChallengeOutcome(decision.context, response.ok);
  return response;
}
