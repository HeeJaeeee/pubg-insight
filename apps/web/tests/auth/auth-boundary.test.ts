import { readFileSync, existsSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

const WEB_ROOT = join(__dirname, "..", "..");
const REPO_ROOT = join(WEB_ROOT, "..", "..");
const PACKAGE_PATH = join(WEB_ROOT, "package.json");
const AUTH_DIR = join(WEB_ROOT, "src", "auth");
const AUTH_ROUTE = join(WEB_ROOT, "src", "app", "api", "auth", "[...all]", "route.ts");

function walk(dir: string): string[] {
  if (!existsSync(dir)) return [];
  const files: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) files.push(...walk(full));
    else files.push(full);
  }
  return files;
}

describe("Phase 3 Better Auth ownership boundary", () => {
  it("pins exactly the approved Phase 3 dependency additions", () => {
    const pkg = JSON.parse(readFileSync(PACKAGE_PATH, "utf8"));
    expect(pkg.dependencies["better-auth"]).toBe("1.7.3");
    expect(pkg.dependencies["@better-auth/redis-storage"]).toBe("1.7.3");
    expect(pkg.dependencies.ioredis).toBe("5.11.1");
    expect(pkg.dependencies.nodemailer).toBe("10.0.7");
    expect(pkg.devDependencies.auth).toBe("1.7.3");
  });

  it("materializes the project auth boundary and Next route adapter", () => {
    expect(existsSync(AUTH_DIR)).toBe(true);
    expect(existsSync(join(AUTH_DIR, "config.ts"))).toBe(true);
    expect(existsSync(join(AUTH_DIR, "server.ts"))).toBe(true);
    expect(existsSync(join(AUTH_DIR, "client.ts"))).toBe(true);
    expect(existsSync(AUTH_ROUTE)).toBe(true);
  });

  it("keeps direct Better Auth imports inside src/auth or the route adapter", () => {
    const allowedRoute = relative(REPO_ROOT, AUTH_ROUTE).replaceAll("\\", "/");
    const offenders: string[] = [];
    for (const file of walk(join(WEB_ROOT, "src"))) {
      const path = relative(REPO_ROOT, file).replaceAll("\\", "/");
      if (path.startsWith("apps/web/src/auth/") || path === allowedRoute) continue;
      if (/\.(tsx?|jsx?)$/.test(file) && /from ["']better-auth/.test(readFileSync(file, "utf8"))) {
        offenders.push(path);
      }
    }
    expect(offenders).toEqual([]);
  });

  it("keeps auth routing separate from FastAPI product routes", () => {
    const route = readFileSync(AUTH_ROUTE, "utf8");
    expect(route).toContain("toNextJsHandler");
    expect(route).toContain('from "@/auth/server"');
    expect(route).not.toContain("/api/v1");
  });
});
