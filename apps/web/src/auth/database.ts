import { Pool } from "pg";

import { readAuthConfig } from "@/auth/config";

let pool: Pool | undefined;

/** Better Auth's PostgreSQL connection is scoped to the auth schema. */
export function getAuthDatabase(): Pool {
  if (pool) return pool;
  const config = readAuthConfig();
  const url = new URL(config.databaseUrl.replace(/^postgresql\+psycopg:/, "postgresql:"));
  // Better Auth CLI/runtime uses the first search_path schema for auth tables.
  url.searchParams.set("options", "-c search_path=auth");
  pool = new Pool({ connectionString: url.toString() });
  return pool;
}
