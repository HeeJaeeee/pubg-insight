import { expect, it, vi } from "vitest";
vi.mock("next/navigation", () => ({ notFound: () => { throw new Error("false404"); } }));
vi.mock("@/seo/server-data", () => ({
  lookupPlayer: async () => ({ status: 428, missing: false }),
  lookupMatch: async () => ({ status: 404, missing: true }),
  matchSnapshot: async () => ({ queries: [], mutations: [] }),
}));
vi.mock("@/app/[locale]/(armory)/players/[platform]/[playerName]/matches/[matchId]/MatchPage", () => ({ default: () => null }));

it("does not declare a match absent before human-gated player discovery", async () => {
  const { generateMetadata } = await import("@/app/[locale]/(armory)/players/[platform]/[playerName]/matches/[matchId]/page");
  const params = Promise.resolve({ locale: "en", platform: "steam", playerName: "FirstVisit", matchId: "match-one" });
  await expect(generateMetadata({ params })).resolves.toBeTruthy();
});
