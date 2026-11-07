export interface HumanGrant { grant: string; expires: number }
/** `speculative`: started by pointer intent, never shown to the person; it gives up quietly instead of escalating. */
export interface HumanCheck { scope: string; signal: AbortSignal; complete: (grant: HumanGrant | null) => void; speculative?: boolean }
const grants = new Map<string, HumanGrant>();
const pending = new Map<string, Promise<HumanGrant | null>>();

function scopeFor(input: Request): string | null {
  try {
    const path = decodeURIComponent(new URL(input.url).pathname);
    return path.match(/^\/api\/v1\/(?:players|matches|leaderboards)\/[^/]+\/[^/]+/)?.[0] ?? null;
  } catch { return null; }
}

function humanGrant(scope: string, speculative = false): Promise<HumanGrant | null> {
  const existing = pending.get(scope);
  if (existing) return existing;
  const promise = new Promise<HumanGrant | null>((resolve) => {
    const controller = new AbortController();
    let settled = false;
    const timer = setTimeout(() => complete(null), 90_000);
    const complete = (value: HumanGrant | null) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(value);
      controller.abort();
    };
    window.dispatchEvent(new CustomEvent<HumanCheck>("pubg-human-check", { detail: { scope, signal: controller.signal, complete, speculative } }));
  }).then((grant) => {
    pending.delete(scope);
    if (grant && /^[0-9a-f]{64}$/.test(grant.grant) && grant.expires > Date.now() / 1000) {
      grants.set(scope, grant);
      return grant;
    }
    return null;
  });
  pending.set(scope, promise);
  return promise;
}

/** Stable stored data stays public; only the browser can ask for permission to advance acquisition. */
/** Resources a background request already tried to get a grant for: it asks once, never again until it succeeds. */
const backgroundTried = new Set<string>();

export async function fetchWithHumanVerification(input: Request, transport: (input: Request) => Promise<Response>): Promise<Response> {
  if (typeof window === "undefined") return transport(input);
  const scope = scopeFor(input);
  if (!scope) return transport(input);
  const background = input.headers.has("x-pubg-background");
  const send = (grant?: HumanGrant) => {
    const headers = new Headers(input.headers);
    headers.delete("x-pubg-grant");
    headers.delete("x-pubg-background");
    if (grant) headers.set("x-pubg-grant", grant.grant);
    return transport(new Request(input.clone(), { headers }));
  };
  const valid = (grant?: HumanGrant) => grant && grant.expires > Date.now() / 1000 ? grant : undefined;
  const remembered = valid(grants.get(scope));
  const response = await send(remembered);
  let needsAcquisition = response.status === 428;
  if (response.ok && !remembered) {
    const data = await response.clone().json().catch(() => null);
    needsAcquisition = data?.state === "pending" || data?.state === "stale" || data?.pending_match_count > 0;
  }
  if (!needsAcquisition || input.signal.aborted) return response;
  // A parallel request may already have completed a check while this response was in flight.
  const newer = valid(grants.get(scope));
  if (newer && newer !== remembered) return send(newer);
  if (remembered) grants.delete(scope);
  // background: one quiet attempt per resource (never a dialog, never a retry loop)
  if (background) {
    if (backgroundTried.has(scope) && !pending.has(scope)) return response;
    backgroundTried.add(scope);
  }
  const grant = await humanGrant(scope, background);
  if (!grant || input.signal.aborted) return response;
  return send(grant); // Exactly one retry, including when the server rejects a freshly issued grant.
}

/**
 * Pointer or touch intent on a player link: ask for the grant before the page does, so the 428 round trip
 * and the check are already done when the page's own requests start. Null when nothing needs doing now
 * (a valid grant exists, or another check is already running: one speculative check at a time).
 */
export function prewarmGrant(platform: string, playerName: string): Promise<HumanGrant | null> | null {
  if (typeof window === "undefined" || pending.size > 0) return null;
  const scope = `/api/v1/players/${platform}/${playerName}`;
  const held = grants.get(scope);
  if (held && held.expires > Date.now() / 1000) return null;
  return humanGrant(scope, true);
}
