import { getMigrations } from "better-auth/db/migration";

import { getAuth } from "@/auth/server";

export interface AuthMigrationPlan {
  toBeCreated: readonly string[];
  toBeAdded: readonly string[];
  unsafeChanges: readonly string[];
  schemaProblems: readonly string[];
}

/**
 * Delegate schema planning/application to Better Auth 1.7.3. No auth DDL is
 * handwritten here; callers must review the plan before invoking apply.
 */
export async function planAuthMigration(): Promise<AuthMigrationPlan & { apply: () => Promise<void> }> {
  const auth = getAuth();
  const migration = await getMigrations(auth.options, { throwOnUnsafe: true });
  return {
    toBeCreated: migration.toBeCreated.map((item) => item.table),
    toBeAdded: migration.toBeAdded.map((item) => item.table),
    unsafeChanges: migration.unsafeChanges,
    schemaProblems: migration.schemaProblems,
    apply: migration.runMigrations,
  };
}
