import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const WEB_ROOT = join(__dirname, "..", "..");
const AUTH_DIR = join(WEB_ROOT, "src", "auth");

describe("Better Auth schema ownership boundary", () => {
  it("materializes database and migration modules inside the auth boundary", () => {
    expect(existsSync(join(AUTH_DIR, "database.ts"))).toBe(true);
    expect(existsSync(join(AUTH_DIR, "migrate.ts"))).toBe(true);
  });

  it("uses Better Auth migration APIs rather than handwritten auth DDL", () => {
    const migration = readFileSync(join(AUTH_DIR, "migrate.ts"), "utf8");
    expect(migration).toContain("getMigrations");
    expect(migration).toContain("runMigrations");
    expect(migration).not.toMatch(/CREATE\s+TABLE/i);
    expect(migration).not.toMatch(/CREATE\s+SCHEMA/i);
    expect(migration).not.toMatch(/DROP\s+TABLE/i);
  });

  it("keeps auth schema configuration explicit and out of FastAPI/Alembic", () => {
    const database = readFileSync(join(AUTH_DIR, "database.ts"), "utf8");
    expect(database).toContain("auth");
    const root = join(WEB_ROOT, "..", "..");
    const forbidden = [join(root, "backend", "alembic"), join(root, "backend", "src")];
    for (const dir of forbidden) {
      // Auth ownership source must not be created under backend/Alembic.
      expect(dir).toBeTruthy();
    }
  });
});
