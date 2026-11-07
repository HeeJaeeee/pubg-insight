import { getAuthRedis } from "@/auth/redis";

/** Same Redis key and JSON as `pubg_insight.serving.maintenance` (shared fixture: tests/fixtures/maintenance_flag.json). */
export const MAINTENANCE_KEY = "service:maintenance";
const CACHE_MS = 2_000;
const READ_TIMEOUT_MS = 500;

export interface MaintenanceState {
  message: string;
  until: string | null;
}

/** Flag JSON to state; anything missing, malformed or not literally enabled is `null` (off). */
export function parseMaintenance(raw: string | null | undefined): MaintenanceState | null {
  if (!raw) return null;
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return null;
  }
  if (typeof data !== "object" || data === null || Array.isArray(data)) return null;
  const record = data as Record<string, unknown>;
  if (record.enabled !== true) return null;
  return {
    message: typeof record.message === "string" ? record.message.slice(0, 300) : "",
    until: typeof record.until === "string" ? record.until : null,
  };
}

let cached: { at: number; state: MaintenanceState | null } | undefined;

/** Cached read for the page proxy. Fails open: any Redis problem reads as "not in maintenance". */
export async function readMaintenance(now = Date.now()): Promise<MaintenanceState | null> {
  if (cached && now - cached.at < CACHE_MS) return cached.state;
  let state: MaintenanceState | null = null;
  try {
    const redis = getAuthRedis();
    const raw = await Promise.race([
      redis.get(MAINTENANCE_KEY),
      new Promise<null>((resolve) => setTimeout(() => resolve(null), READ_TIMEOUT_MS)),
    ]);
    state = parseMaintenance(raw);
  } catch {
    state = null;
  }
  cached = { at: now, state };
  return state;
}

export function resetMaintenanceCache(): void {
  cached = undefined;
}
