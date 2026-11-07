import { isMaintenanceAdmin } from "@/maintenance/admin";
import { readMaintenance } from "@/maintenance/flag";
import { retryAfterSeconds } from "@/maintenance/render";

/**
 * Gate for Next route handlers that sit outside the page proxy (`/api/*`, ADR 0011): while maintenance is on, everyone
 * but a signed-in administrator gets a 503 JSON refusal. Returns `null` when the request may continue (flag off, Redis
 * unreadable, or an administrator).
 */
export async function maintenanceRefusal(request: Request): Promise<Response | null> {
  const state = await readMaintenance();
  if (!state) return null;
  const forward: Record<string, string> = {};
  for (const name of ["x-real-ip", "x-forwarded-for", "user-agent"]) {
    const value = request.headers.get(name);
    if (value) forward[name] = value;
  }
  if (await isMaintenanceAdmin(request.headers.get("cookie"), fetch, Date.now(), forward)) return null;
  return Response.json(
    { detail: { code: "MAINTENANCE_MODE", message: state.message || "Service maintenance is in progress", until: state.until } },
    { status: 503, headers: { "Cache-Control": "no-store", "Retry-After": String(retryAfterSeconds(state.until)) } },
  );
}

/** Account-creating and mail-sending auth routes stay closed during maintenance; sign-in, 2FA, session and token stay open. */
export const MAINTENANCE_CLOSED_AUTH = /\/(sign-up|request-password-reset|reset-password|send-verification-email|verify-email|change-email)(\/|$)/;
