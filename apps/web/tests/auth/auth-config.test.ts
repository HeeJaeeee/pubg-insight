import { describe, expect, it } from "vitest";

describe("Phase 3 auth configuration contract", () => {
  it("does not persist service JWTs in browser storage", async () => {
    const { readFileSync } = await import("node:fs");
    const { join } = await import("node:path");
    const src = join(__dirname, "..", "..", "src");
    const files = ["auth/config.ts", "auth/server.ts", "auth/client.ts"].map((file) =>
      join(src, file),
    );
    for (const file of files) {
      const content = readFileSync(file, "utf8");
      expect(content).not.toMatch(/localStorage|sessionStorage/);
    }
  });

  it("requires explicit Better Auth URL, secret, database, and Redis configuration", async () => {
    const { readFileSync } = await import("node:fs");
    const { join } = await import("node:path");
    const config = readFileSync(join(__dirname, "..", "..", "src", "auth", "config.ts"), "utf8");
    for (const name of ["BETTER_AUTH_URL", "BETTER_AUTH_SECRET", "DATABASE_URL", "REDIS_URL"]) {
      expect(config).toContain(name);
    }
    expect(config).toContain("production");
  });
});
