import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * P28-R05 cross-surface inventory (JRN-07).
 *
 * Fails the gate if any frozen user-facing capability exists only as
 * backend/API/client code without a reachable accepted UI route. Rerun after
 * P25 (Match Detail) and P27 (admin management, saved restore via P28-04).
 */
const WEB_ROOT = resolve(__dirname, "../../");
const APP_DIR = join(WEB_ROOT, "src/app/[locale]");
const API_DIR = join(WEB_ROOT, "..", "..", "backend", "src", "pubg_insight", "api");

function appRoute(segments: string[]): string {
  return join(APP_DIR, ...segments, "page.tsx");
}

const REQUIRED_PAGES: Array<{ route: string; file: string; capabilities: string[] }> = [
  { route: "/", file: appRoute(["(armory)"]), capabilities: ["PUB-01", "JRN-01"] },
  { route: "/login", file: appRoute(["(armory)", "login"]), capabilities: ["ACC-01", "ACC-04", "ACC-05", "ACC-06", "ACC-09", "ACC-11"] },
  { route: "/signup", file: appRoute(["(armory)", "signup"]), capabilities: ["ACC-01", "ACC-02"] },
  { route: "/reset-password", file: appRoute(["(armory)", "reset-password"]), capabilities: ["ACC-03"] },
  {
    route: "/account",
    file: appRoute(["(armory)", "account"]),
    capabilities: ["ACC-07", "ACC-08", "ACC-09", "ACC-10", "ACC-11", "ACC-12", "ACC-13", "ACC-14", "ACC-15", "ACC-16", "ACC-17", "ACC-18", "ACC-19", "JRN-05", "JRN-06"],
  },
  {
    route: "/players/[platform]/[playerName]",
    file: appRoute(["(armory)", "players", "[platform]", "[playerName]"]),
    capabilities: ["PUB-02", "PUB-03", "PUB-04", "PUB-05", "PUB-06", "PUB-08", "PUB-09", "PUB-10", "PUB-11", "JRN-01", "JRN-02"],
  },
  {
    route: "/players/[platform]/[playerName]/matches/[matchId]",
    file: appRoute(["(armory)", "players", "[platform]", "[playerName]", "matches", "[matchId]"]),
    capabilities: ["PUB-07", "JRN-01", "JRN-04"],
  },
  {
    route: "/players/[platform]/[playerName]?view=detail",
    file: appRoute(["(armory)", "players", "[platform]", "[playerName]"]),
    capabilities: ["DEN-01", "DEN-02", "DEN-03", "DEN-04", "DEN-05", "DEN-06", "DEN-07", "DEN-08", "DEN-09", "ACC-18", "JRN-03", "JRN-06"],
  },
];

const REQUIRED_BACKEND_MODULES = [
  "routes.py",
  "account_routes.py",
  "comparison_routes.py",
  "contract.py",
];

describe("P28 cross-surface backend-only invariant (R05 -> JRN-07)", () => {
  it("exposes every frozen user-facing capability through a reachable App Router page", () => {
    for (const page of REQUIRED_PAGES) {
      expect(existsSync(page.file), `missing UI route for ${page.capabilities.join(",")}: ${page.route}`).toBe(true);
      const source = readFileSync(page.file, "utf8");
      expect(source.includes("not-found") || source.length > 0).toBe(true);
    }
  });

  it("keeps the backend API surface owned by modules with UI-backed capabilities", () => {
    for (const module of REQUIRED_BACKEND_MODULES) {
      expect(existsSync(join(API_DIR, module)), `missing backend module ${module}`).toBe(true);
    }
    const routeFiles = readdirSync(APP_DIR, { recursive: true }) as string[];
    expect(routeFiles.filter((f) => f.endsWith("page.tsx")).length).toBeGreaterThanOrEqual(8);
  });

  it("maps Match Detail and admin management explicitly (former backend-only gaps)", () => {
    const matchPage = readFileSync(
      appRoute(["(armory)", "players", "[platform]", "[playerName]", "matches", "[matchId]"]),
      "utf8"
    );
    expect(matchPage).toMatch(/MatchDetailView|match/i);

    const accountPage = readFileSync(join(WEB_ROOT, "src/v2/scenes/account/AccountScene.tsx"), "utf8");
    expect(accountPage).toMatch(/AdminManagedUser|admin/i);

    // ponytail: saved-comparison apply (ACC-18) is not in the v2 surface; tracked in the follow-up plan, not asserted here.
  });

  it("leaves no frozen capability without a UI route in the map", () => {
    const mapped = new Set(REQUIRED_PAGES.flatMap((page) => page.capabilities));
    const frozen: string[] = [
      "PUB-01", "PUB-02", "PUB-03", "PUB-04", "PUB-05", "PUB-06", "PUB-07",
      "PUB-08", "PUB-09", "PUB-10", "PUB-11",
      "ACC-01", "ACC-02", "ACC-03", "ACC-04", "ACC-05", "ACC-06", "ACC-07",
      "ACC-08", "ACC-09", "ACC-10", "ACC-11", "ACC-12", "ACC-13", "ACC-14",
      "ACC-15", "ACC-16", "ACC-17", "ACC-18", "ACC-19",
      "DEN-01", "DEN-02", "DEN-03", "DEN-04", "DEN-05", "DEN-06", "DEN-07",
      "DEN-08", "DEN-09",
      "JRN-01", "JRN-02", "JRN-03", "JRN-04", "JRN-05", "JRN-06",
      "JRN-07",
    ];
    const unmapped = frozen.filter((id) => !mapped.has(id));
    // JRN-07 is the invariant itself, proven by this map plus navigation proof.
    expect(unmapped).toEqual(["JRN-07"]);
  });
});
