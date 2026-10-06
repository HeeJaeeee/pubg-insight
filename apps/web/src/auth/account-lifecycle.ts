import type { Pool } from "pg";

import { getAuthDatabase } from "@/auth/database";
import { logSecurityEvent } from "@/auth/security-events";

export interface AppAccountCleanupHandler {
  request(authSubject: string): Promise<{ cleaned: boolean; timestamp: string }>;
  isCleaned(authSubject: string): boolean;
  registerCleanupHook?(hook: (authSubject: string) => Promise<void>): void;
}

export class DefaultAppAccountCleanup implements AppAccountCleanupHandler {
  private cleanedSubjects = new Set<string>();
  private cleanupHooks: Array<(authSubject: string) => Promise<void>> = [];

  registerCleanupHook(hook: (authSubject: string) => Promise<void>): void {
    this.cleanupHooks.push(hook);
  }

  async request(authSubject: string): Promise<{ cleaned: boolean; timestamp: string }> {
    // Idempotent application cleanup boundary: executes registered hooks and records subject
    for (const hook of this.cleanupHooks) {
      await hook(authSubject);
    }
    this.cleanedSubjects.add(authSubject);
    return {
      cleaned: true,
      timestamp: new Date().toISOString(),
    };
  }

  isCleaned(authSubject: string): boolean {
    return this.cleanedSubjects.has(authSubject);
  }
}

export const AppAccountCleanup = new DefaultAppAccountCleanup();

export async function deleteAppOwnedAccountData(
  authSubject: string,
  database: Pool = getAuthDatabase(),
): Promise<void> {
  const client = await database.connect();
  try {
    await client.query("BEGIN");
    await client.query(
      "DELETE FROM app.saved_comparisons WHERE auth_subject = $1",
      [authSubject],
    );
    await client.query(
      "DELETE FROM app.recent_player_searches WHERE auth_subject = $1",
      [authSubject],
    );
    await client.query(
      "DELETE FROM app.player_favorites WHERE auth_subject = $1",
      [authSubject],
    );
    await client.query(
      "DELETE FROM app.account_preferences WHERE auth_subject = $1",
      [authSubject],
    );
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

let databaseCleanupRegistered = false;

export function registerAppAccountDatabaseCleanup(): void {
  if (databaseCleanupRegistered) return;
  AppAccountCleanup.registerCleanupHook(deleteAppOwnedAccountData);
  databaseCleanupRegistered = true;
}

export function isSessionFreshForDeletion(
  sessionCreatedAt: Date | string | number,
  maxAgeSeconds = 300,
): boolean {
  const created = new Date(sessionCreatedAt).getTime();
  const now = Date.now();
  return now - created <= maxAgeSeconds * 1000;
}

export interface DeleteAccountRequest {
  authSubject: string;
  password?: string;
  isOAuthOnly?: boolean;
  sessionFresh: boolean;
}

export async function processAccountDeletion(
  request: DeleteAccountRequest,
  cleanup: AppAccountCleanupHandler = AppAccountCleanup,
): Promise<{ success: boolean; authSubject: string }> {
  if (!request.sessionFresh) {
    throw new Error("REAUTHENTICATION_REQUIRED: Session is stale for sensitive account deletion");
  }

  if (!request.isOAuthOnly && (!request.password || request.password.trim() === "")) {
    throw new Error("PASSWORD_REQUIRED: Credential accounts require password confirmation to delete");
  }

  // Trigger app cleanup boundary idempotently
  await cleanup.request(request.authSubject);

  logSecurityEvent({
    type: "AUTH_ACCOUNT_DELETED",
    timestamp: new Date().toISOString(),
    detail: {
      authSubject: request.authSubject,
      isOAuthOnly: Boolean(request.isOAuthOnly),
    },
  });

  return {
    success: true,
    authSubject: request.authSubject,
  };
}
