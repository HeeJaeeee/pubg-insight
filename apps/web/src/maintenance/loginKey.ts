import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * While maintenance is on, the sign-in page is hidden from everyone but administrators, who still need a way in when
 * their session has ended. The page opens only with `?mk=<key>`; the key is derived from the auth secret (stable, no
 * storage, never sent to visitors) and shown to signed-in administrators on the maintenance control page. It opens the
 * sign-in form only: every other page still needs an administrator session.
 */
export function maintenanceLoginKey(secret: string): string {
  return createHmac("sha256", secret).update("pubg-insight-maintenance-login").digest("hex").slice(0, 24);
}

export function matchesLoginKey(candidate: string | null, key: string): boolean {
  if (!candidate || candidate.length !== key.length) return false;
  return timingSafeEqual(Buffer.from(candidate), Buffer.from(key));
}
