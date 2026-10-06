/**
 * Memory-only Better Auth service JWT boundary.
 *
 * The service JWT is requested on-demand from the same-origin `/api/auth/token`
 * endpoint. In accordance with Phase 6 security invariants:
 * - The token is held in-memory only.
 * - It is NEVER stored in localStorage, sessionStorage, document.cookie, or IndexedDB.
 * - A 401 on a protected endpoint triggers at most one service token refresh and retry.
 */

let inMemoryToken: string | null = null;

export function clearServiceTokenCache(): void {
  inMemoryToken = null;
}

export interface GetServiceTokenOptions {
  forceRefresh?: boolean;
}

export async function getServiceToken(
  options: GetServiceTokenOptions = {}
): Promise<string | null> {
  if (!options.forceRefresh && inMemoryToken !== null) {
    return inMemoryToken;
  }

  try {
    const response = await fetch("/api/auth/token", {
      method: "GET",
      headers: {
        Accept: "application/json",
      },
      credentials: "same-origin",
    });

    if (!response.ok) {
      inMemoryToken = null;
      return null;
    }

    const data = await response.json();
    if (data && typeof data.token === "string" && data.token.length > 0) {
      inMemoryToken = data.token;
      return inMemoryToken;
    }

    inMemoryToken = null;
    return null;
  } catch {
    inMemoryToken = null;
    return null;
  }
}

/**
 * Execute an authenticated API call with a service token.
 * If the operation throws a 401, refresh the token and retry EXACTLY ONCE.
 */
export async function withServiceToken<T>(
  operation: (token: string) => Promise<T>
): Promise<T> {
  let token = await getServiceToken();
  if (!token) {
    const err = new Error("Not authenticated: no service token available");
    (err as any).status = 401;
    throw err;
  }

  try {
    return await operation(token);
  } catch (error: any) {
    const status = error?.status || error?.statusCode || error?.response?.status;
    if (status === 401) {
      // Bounded single retry: refresh token and attempt once more
      token = await getServiceToken({ forceRefresh: true });
      if (!token) {
        throw error;
      }
      return await operation(token);
    }
    throw error;
  }
}
