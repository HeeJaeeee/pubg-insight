/** v2 route builders. The Armory is served at the site root; this prefix stays "" (no trailing slash). */
export const V2_BASE = "";

export function playerPath(platform: string, playerName: string): string {
  return `${V2_BASE}/players/${encodeURIComponent(platform)}/${encodeURIComponent(playerName)}`;
}

export function matchPath(platform: string, playerName: string, matchId: string): string {
  return `${playerPath(platform, playerName)}/matches/${encodeURIComponent(matchId)}`;
}

/** `/compare?p=platform:name&p=…` (same token format `parseCompareTokens` reads). */
export function comparePath(targets: readonly { platform: string; playerName: string }[]): string {
  const params = new URLSearchParams();
  for (const t of targets) params.append("p", `${t.platform}:${t.playerName}`);
  const q = params.toString();
  return q ? `${V2_BASE}/compare?${q}` : `${V2_BASE}/compare`;
}

/** `/maps/<slug>`: the slug is the lower-case official map name (see `mapSlug` in the asset registry). */
export function mapPath(slug: string): string {
  return `${V2_BASE}/maps/${encodeURIComponent(slug)}`;
}

/** Link-preview / saved image of a shareable page (`/api/og/<kind>`; see app/api/og). */
export function ogImagePath(kind: "parts" | "map" | "compare" | "match", params: Record<string, string | readonly string[] | null | undefined>): string {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    for (const v of typeof value === "string" ? [value] : (value ?? [])) query.append(key, v);
  }
  return `/api/og/${kind}?${query.toString()}`;
}

export function leaderboardPath(shard: string): string {
  return `${V2_BASE}/leaderboards?${new URLSearchParams({ shard }).toString()}`;
}

/** Account, auth and legal surfaces. */
export const V2_ROUTES = {
  login: `${V2_BASE}/login`,
  signup: `${V2_BASE}/signup`,
  resetPassword: `${V2_BASE}/reset-password`,
  verified: `${V2_BASE}/verified`,
  welcome: `${V2_BASE}/welcome`,
  account: `${V2_BASE}/account`,
  privacy: `${V2_BASE}/privacy`,
  terms: `${V2_BASE}/terms`,
  notices: `${V2_BASE}/notices`,
  admin: `${V2_BASE}/admin`,
  adminNotices: `${V2_BASE}/admin/notices`,
  adminMaintenance: `${V2_BASE}/admin/maintenance`,
  patchNotes: `${V2_BASE}/patch-notes`,
  adminPatchNotes: `${V2_BASE}/admin/patch-notes`,
  adminUsers: `${V2_BASE}/admin/users`,
} as const;

/** Only same-origin paths are accepted as a post-login destination (no open redirects). */
export function safeNextPath(next: string | null | undefined, fallback: string = V2_ROUTES.account): string {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.includes("\\") || /[\r\n]/.test(next)) return fallback;
  try {
    const url = new URL(next, "https://x.invalid");
    return url.origin === "https://x.invalid" ? `${url.pathname}${url.search}${url.hash}` : fallback;
  } catch {
    return fallback;
  }
}
