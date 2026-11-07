/**
 * PUBG Insight generated REST client boundary.
 *
 * Types come exclusively from `contracts/generated/api.d.ts`, which is generated
 * from the FastAPI/Pydantic OpenAPI contract. Do not hand-write duplicate
 * product response interfaces here. Feature components consume this module;
 * they never call raw `fetch()` for product APIs.
 */
import createClient from "openapi-fetch";
import type { paths } from "../../../../contracts/generated/api.d.ts";
import { fetchWithHumanVerification } from "@/api/humanVerification";
import { getServiceToken } from "@/api/serviceToken";

const getBaseUrl = (): string => {
  if (typeof window !== "undefined") {
    return "";
  }
  return process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
};

/** A product request that has not answered in this long is treated as a gateway timeout. */
export const REQUEST_TIMEOUT_MS = 25_000;

/**
 * Global fetch with a deadline. When the service is overloaded a hung request becomes a
 * synthetic 504 (retried with backoff by `requestWithBackoff`, then shown as the busy screen)
 * instead of leaving a section loading forever. A caller's own abort is passed through as-is.
 */
export async function fetchWithTimeout(input: Request, timeoutMs = REQUEST_TIMEOUT_MS): Promise<Response> {
  const timeout = AbortSignal.timeout(timeoutMs);
  const signal = typeof AbortSignal.any === "function" ? AbortSignal.any([input.signal, timeout]) : timeout;
  try {
    return await fetch(new Request(input, { signal }));
  } catch (error) {
    if (timeout.aborted && !input.signal.aborted) {
      return new Response(JSON.stringify({ detail: { code: "REQUEST_TIMEOUT" } }), {
        status: 504,
        headers: { "content-type": "application/json" },
      });
    }
    throw error;
  }
}

let administratorBypass = false;

/**
 * Maintenance mode (ADR 0011) lets only administrators through `/api/v1`, and public product reads carry no
 * credentials. On a `MAINTENANCE_MODE` 503 a signed-in browser retries once with its service token; after the first
 * success later requests carry the token at once. A non-administrator's token is refused again, so nothing changes
 * for them (and nothing is sent when no one is signed in).
 */
export async function fetchWithMaintenanceBypass(input: Request, transport: (input: Request) => Promise<Response>): Promise<Response> {
  if (typeof window === "undefined" || input.headers.has("authorization")) return transport(input);
  const base = input.clone();
  // The service token lives 15 minutes and the guard answers an expired token with 401: refresh once, then retry.
  const withToken = async (): Promise<Response | null> => {
    for (const forceRefresh of [false, true]) {
      const token = await getServiceToken({ forceRefresh });
      if (!token) return null;
      const headers = new Headers(base.headers);
      headers.set("authorization", `Bearer ${token}`);
      const response = await transport(new Request(base.clone(), { headers }));
      if (response.status !== 401) return response;
    }
    return null;
  };
  if (administratorBypass) {
    const first = await withToken();
    if (first && !(await isMaintenanceRefusal(first))) return first;
    administratorBypass = false;
    return first ?? transport(base.clone());
  }
  const response = await transport(input);
  if (!(await isMaintenanceRefusal(response))) return response;
  const retried = await withToken();
  if (!retried) return response;
  administratorBypass = !(await isMaintenanceRefusal(retried));
  return retried;
}

async function isMaintenanceRefusal(response: Response): Promise<boolean> {
  if (response.status !== 503) return false;
  const body = await response.clone().json().catch(() => null);
  return body?.detail?.code === "MAINTENANCE_MODE";
}

export const apiClient = createClient<paths>({
  baseUrl: getBaseUrl(),
  fetch: (input) => fetchWithHumanVerification(input, (request) => fetchWithMaintenanceBypass(request, fetchWithTimeout)),
  // The API marks public product GETs `max-age=60`, including pending/partial serving states.
  // The browser must not answer the 1.5–3 s ingestion polling from its HTTP cache, so every
  // request revalidates with the server; react-query is the client-side cache layer.
  cache: "no-cache",
});
