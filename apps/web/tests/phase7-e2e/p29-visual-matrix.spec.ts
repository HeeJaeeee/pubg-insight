import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { expect, test, type Browser, type Page } from "@playwright/test";
import {
  cleanPhase7Fixture,
  installApiProxy,
  loginViaUI,
  registerAndVerifyUser,
  seedPhase7Fixture,
} from "./support";

const OUT = path.resolve(__dirname, "../../test-results/p29-visual");
const MANIFEST = path.join(OUT, "manifest.json");

const VIEWPORTS = [
  { name: "390", width: 390, height: 844 },
  { name: "1024", width: 1024, height: 768 },
  { name: "1440", width: 1440, height: 900 },
] as const;

const THEMES = ["dark", "light"] as const;

type Theme = (typeof THEMES)[number];

const shots: Array<{ file: string; route: string; viewport: string; theme: Theme }> = [];

function shotPath(route: string, viewport: string, theme: Theme): string {
  const slug = route === "/" ? "home" : route.replaceAll("/", "_").replace(/^_/, "");
  return path.join(OUT, `${slug}-${viewport}-${theme}.png`);
}

async function capture(
  page: Page,
  route: string,
  viewport: (typeof VIEWPORTS)[number],
  theme: Theme,
): Promise<void> {
  const target = shotPath(route, viewport.name, theme);
  await page.screenshot({ path: target, fullPage: true });
  const dimensions = await page.evaluate(() => ({
    innerWidth: window.innerWidth,
    documentWidth: document.documentElement.scrollWidth,
  }));
  expect(
    dimensions.documentWidth,
    `${route} ${viewport.name}/${theme} overflow`
  ).toBeLessThanOrEqual(dimensions.innerWidth + 1);
  shots.push({ file: path.basename(target), route, viewport: viewport.name, theme });
}

async function freshContext(browser: Browser, viewport: (typeof VIEWPORTS)[number], theme: Theme) {
  return browser.newContext({
    viewport: { width: viewport.width, height: viewport.height },
    colorScheme: theme,
  });
}

test.describe("P29 Visual Matrix (C03)", () => {
  test.beforeAll(() => {
    mkdirSync(OUT, { recursive: true });
    seedPhase7Fixture();
  });
  test.beforeEach(() => seedPhase7Fixture());
  test.afterAll(() => cleanPhase7Fixture());

  test("captures anonymous routes across viewports and themes", async ({ browser }) => {
    test.setTimeout(600_000);
    for (const viewport of VIEWPORTS) {
      for (const theme of THEMES) {
        const context = await freshContext(browser, viewport, theme);
        const page = await context.newPage();
        await installApiProxy(page, { expandWeapons: true });

        await page.goto("/", { waitUntil: "domcontentloaded" });
        await expect(page.getByRole("textbox", { name: "플레이어 닉네임" })).toBeVisible();
        await capture(page, "/", viewport, theme);

        await page.goto("/login", { waitUntil: "domcontentloaded" });
        await expect(page.getByRole("button", { name: "로그인" })).toBeVisible();
        await capture(page, "/login", viewport, theme);

        await page.goto("/signup", { waitUntil: "domcontentloaded" });
        await capture(page, "/signup", viewport, theme);

        await page.goto("/players/steam/WiskyNINJA", { waitUntil: "domcontentloaded" });
        await expect(page.getByRole("heading", { name: "WiskyNINJA" })).toBeVisible();
        await capture(page, "/players/steam/WiskyNINJA", viewport, theme);

        await page.goto("/players/steam/WiskyNINJA/statistics", { waitUntil: "domcontentloaded" });
        await expect(page.getByRole("table", { name: "무기 상세 통계" })).toBeVisible();
        await capture(page, "/players/steam/WiskyNINJA/statistics", viewport, theme);

        await page.goto("/players/steam/GhostPlayerNeverPlayedEver999", {
          waitUntil: "domcontentloaded",
        });
        await expect(page.getByRole("alert")).toBeVisible();
        await capture(page, "/players/steam/not-found", viewport, theme);

        await context.close();
      }
    }
  });

  test("captures match journey and unknown-weapon state", async ({ browser }) => {
    test.setTimeout(600_000);
    for (const theme of THEMES) {
      const context = await freshContext(browser, VIEWPORTS[2], theme);
      const page = await context.newPage();
      await installApiProxy(page, { expandWeapons: true });

      await page.goto("/players/steam/WiskyNINJA", { waitUntil: "domcontentloaded" });
      const matchSection = page.locator("section[aria-label='최근 경기']");
      await matchSection.getByRole("link").first().click();
      await page.waitForURL("**/players/steam/WiskyNINJA/matches/*");
      await expect(page.getByRole("link", { name: "플레이어로 돌아가기" })).toBeVisible();
      const matchId = new URL(page.url()).pathname.split("/").at(-1) ?? "match";
      await capture(page, `/players/steam/WiskyNINJA/matches/${matchId}`, VIEWPORTS[2], theme);

      await page.goto("/players/steam/WiskyNINJA/statistics", { waitUntil: "domcontentloaded" });
      await expect(page.getByRole("table", { name: "무기 상세 통계" })).toBeVisible({ timeout: 15_000 });
      await expect(page.getByText("알 수 없는 무기").first()).toBeVisible({ timeout: 15_000 });
      await capture(page, "/players/steam/WiskyNINJA/statistics-unknown", VIEWPORTS[2], theme);

      await context.close();
    }
  });

  test("captures the authenticated account surface", async ({ browser, request }) => {
    test.setTimeout(600_000);
    const runId = `${Date.now().toString(36)}-${process.pid}`;
    const email = `p29-visual-${runId}@local.pubg-insight.test`;
    const password = `P29Visual#${runId}!secure-matrix`;
    await registerAndVerifyUser(request, email, password);

    for (const theme of THEMES) {
      const context = await freshContext(browser, VIEWPORTS[2], theme);
      const page = await context.newPage();
      await installApiProxy(page);
      await loginViaUI(page, email, password);
      await page.goto("/account", { waitUntil: "domcontentloaded" });
      await expect(page.getByRole("heading", { name: "저장된 비교" })).toBeVisible();
      await capture(page, "/account", VIEWPORTS[2], theme);
      await context.close();
    }
  });

  test.afterAll(() => {
    const files = readdirSync(OUT).filter((f) => f.endsWith(".png")).sort();
    expect(files.length).toBeGreaterThan(0);
    const hashes = new Map<string, string>();
    for (const file of files) {
      const digest = createHash("sha256").update(readFileSync(path.join(OUT, file))).digest("hex");
      hashes.set(file, digest);
    }
    for (const viewport of VIEWPORTS.map((v) => v.name)) {
      for (const entry of shots.filter((s) => s.viewport === viewport)) {
        const dark = `${entry.file.replace(/-(dark|light)\.png$/, "")}-dark.png`;
        const light = `${entry.file.replace(/-(dark|light)\.png$/, "")}-light.png`;
        if (hashes.has(dark) && hashes.has(light)) {
          expect(hashes.get(dark), `${entry.route} ${viewport} dark/light distinct`).not.toBe(
            hashes.get(light)
          );
        }
      }
    }
    writeFileSync(
      MANIFEST,
      JSON.stringify({ shots, files, generatedAt: new Date().toISOString() }, null, 2)
    );
  });
});
