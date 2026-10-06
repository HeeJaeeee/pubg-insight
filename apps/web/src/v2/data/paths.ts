/** v2 route builders (single place to change when routes swap in plan Task 13). */
export const V2_BASE = "/v2";

export function playerPath(platform: string, playerName: string): string {
  return `${V2_BASE}/players/${encodeURIComponent(platform)}/${encodeURIComponent(playerName)}`;
}

export function matchPath(platform: string, playerName: string, matchId: string): string {
  return `${playerPath(platform, playerName)}/matches/${encodeURIComponent(matchId)}`;
}

/** `/v2/compare?p=platform:name&p=…` (same token format `parseCompareTokens` reads). */
export function comparePath(targets: readonly { platform: string; playerName: string }[]): string {
  const params = new URLSearchParams();
  for (const t of targets) params.append("p", `${t.platform}:${t.playerName}`);
  const q = params.toString();
  return q ? `${V2_BASE}/compare?${q}` : `${V2_BASE}/compare`;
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
  adminNotices: `${V2_BASE}/admin/notices`,
  adminUsers: `${V2_BASE}/admin/users`,
} as const;

/** Only same-origin v2 paths are accepted as a post-login destination (no open redirects). */
export function safeNextPath(next: string | null | undefined, fallback: string = V2_ROUTES.account): string {
  if (!next || !next.startsWith(`${V2_BASE}`) || next.startsWith("//") || next.includes("\\") || /[\r\n]/.test(next)) return fallback;
  try {
    const url = new URL(next, "https://x.invalid");
    return url.origin === "https://x.invalid" && url.pathname.startsWith(V2_BASE) ? `${url.pathname}${url.search}${url.hash}` : fallback;
  } catch {
    return fallback;
  }
}
