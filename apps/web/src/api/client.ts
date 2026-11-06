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

export const apiClient = createClient<paths>({
  baseUrl: getBaseUrl(),
  fetch: (input) => fetchWithHumanVerification(input, fetchWithTimeout),
  // The API marks public product GETs `max-age=60`, including pending/partial serving states.
  // The browser must not answer the 1.5–3 s ingestion polling from its HTTP cache, so every
  // request revalidates with the server; react-query is the client-side cache layer.
  cache: "no-cache",
});
