import { getAuthDatabase } from "@/auth/database";
import { getAuth } from "@/auth/server";

export type PersistedThemeMode = "system" | "light" | "dark";

interface ThemeQueryResult {
  rows?: Array<{ theme_mode?: string | null }>;
}

export async function resolvePersistedThemeMode(
  requestHeaders: Headers,
): Promise<PersistedThemeMode> {
  try {
    const session = await getAuth().api.getSession({ headers: requestHeaders });
    const userId = (session?.user as { id?: string } | undefined)?.id;
    if (!userId) return "system";

    const client = await getAuthDatabase().connect();
    try {
      const result = (await client.query(
        "SELECT theme_mode FROM app.account_preferences WHERE auth_subject = $1 LIMIT 1",
        [userId],
      )) as ThemeQueryResult;
      const mode = result.rows?.[0]?.theme_mode;
      return mode === "light" || mode === "dark" ? mode : "system";
    } finally {
      client.release();
    }
  } catch {
    return "system";
  }
}
