import { maintenanceRefusal } from "@/maintenance/guard";
import { decodeBanNotice } from "@/auth/ban-notice";
import { readAuthConfig } from "@/auth/config";

/**
 * Verifies the signed notice that a refused (banned) sign-in carried back to the login page and
 * returns its reason / end date. Nothing is shown unless the signature checks out, so a crafted
 * `?error=BANNED_USER&error_description=...` link cannot put arbitrary text on the page.
 * Read-only and unauthenticated by design: the caller has no session (the sign-in was refused).
 */
const NO_STORE = { "Cache-Control": "no-store" };

export async function POST(request: Request) {
  const refused = await maintenanceRefusal(request);
  if (refused) return refused;
  let secret: string;
  try {
    secret = readAuthConfig().secret;
  } catch {
    return Response.json({ code: "AUTH_UNAVAILABLE" }, { status: 503, headers: NO_STORE });
  }
  let token: unknown;
  try {
    token = ((await request.json()) as { token?: unknown }).token;
  } catch {
    return Response.json({ code: "INVALID_BODY" }, { status: 400, headers: NO_STORE });
  }
  const notice = decodeBanNotice(token, secret);
  if (!notice) return Response.json({ code: "INVALID_NOTICE" }, { status: 400, headers: NO_STORE });
  return Response.json(notice, { headers: NO_STORE });
}
