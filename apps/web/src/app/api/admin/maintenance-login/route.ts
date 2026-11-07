import { assertAdminAccess } from "@/auth/admin";
import { readAuthConfig } from "@/auth/config";
import { getAuth } from "@/auth/server";
import { maintenanceLoginKey } from "@/maintenance/loginKey";

export const runtime = "nodejs";

/** The maintenance-time sign-in address, for signed-in administrators with two-factor only (ADR 0011). */
export async function GET(request: Request): Promise<Response> {
  const noStore = { "Cache-Control": "private, no-store" };
  const session = await getAuth().api.getSession({ headers: request.headers });
  const user = session?.user as { id?: string; email?: string; role?: string; twoFactorEnabled?: boolean | null } | undefined;
  if (!user) return Response.json({ code: "UNAUTHENTICATED" }, { status: 401, headers: noStore });
  try {
    assertAdminAccess({ id: user.id, email: user.email, role: user.role, twoFactorEnabled: Boolean(user.twoFactorEnabled) });
  } catch {
    return Response.json({ code: "ADMIN_REQUIRED" }, { status: 403, headers: noStore });
  }
  return Response.json({ path: `/login?mk=${maintenanceLoginKey(readAuthConfig().secret)}` }, { headers: noStore });
}
