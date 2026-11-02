/**
 * Coverage gate: every weapon/attachment id observed in real captured responses
 * (and every id in the official dictionaries) must resolve to a name AND an
 * official image, except the explicitly documented ids below.
 */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import itemNames from "../../src/v2/assets/data/dictionaries/telemetry/item/itemId.json";
import newsArt from "../../src/v2/assets/news-art.generated.json";
import {
  UNKNOWN_ATTACHMENT_LABEL,
  UNKNOWN_WEAPON_LABEL,
  isExcludedWeaponId,
  resolveAttachment,
  resolveWeapon,
} from "../../src/v2/assets/registry";

/** User decisions 2026-09-27: presented exactly as their base weapon (name + official art). */
const ALIASED_IDS: Readonly<Record<string, string>> = {
  Item_Weapon_Julies_Kar98k_C: "Item_Weapon_Kar98k_C",
  Item_Weapon_PackageFlare_C: "Item_Weapon_FlareGun_C",
  Item_Weapon_PackageFlare_nonDest_C: "Item_Weapon_FlareGun_C",
};
/** User decision 2026-09-27: not a combat item; excluded from every weapon surface. */
const EXCLUDED_IDS = new Set(["Item_Weapon_Juju_C"]);
/**
 * Items absent from api-assets and the catalog whose art is an official KRAFTON news/announcement
 * image crop (tools/import_news_item_art.mjs). Round 3: the user required all of these to have images.
 */
const NEWS_ART_IDS = [
  "Item_Weapon_CoverStructDropHandFlare_C",
  "Item_Weapon_Ziplinegun_C",
  "Item_Attach_Weapon_Upper_Thermal_C",
] as const;
/** Dictionary entries that are not weapons players attack with (tools / event props). */
const NON_COMBAT_DICTIONARY = new Set([
  "Item_Weapon_BlueChipDetector_C",
  "Item_Weapon_Drone_C",
  "Item_Weapon_Spotter_Scope_C",
  "Item_Weapon_TacPack_C",
  "Item_Weapon_TraumaBag_C",
  "Item_Weapon_Rock_C",
  "Item_Weapon_Snowball_C",
  "Item_Weapon_SpikeTrap_C",
  "Item_Weapon_DecoyGrenade_C",
  "Item_Weapon_Grenade_Warmode_C",
]);

const FIXTURES = join(__dirname, "..", "..", "src", "v2", "lab", "fixtures");
const PUBLIC = join(__dirname, "..", "..", "public");

function observedIds() {
  const weapons = new Set<string>();
  const attachments = new Set<string>();
  for (const file of readdirSync(FIXTURES).filter((f) => f.endsWith(".json"))) {
    const bundle = JSON.parse(readFileSync(join(FIXTURES, file), "utf8"));
    for (const w of bundle.weapons?.weapons ?? []) weapons.add(w.weapon_item_id);
    for (const c of Object.values(bundle.attachments ?? {}) as Array<{ attachments?: Array<{ attachment_item_id: string }> } | null>) {
      for (const a of c?.attachments ?? []) attachments.add(a.attachment_item_id);
    }
  }
  return { weapons, attachments };
}

describe("asset coverage", () => {
  const { weapons, attachments } = observedIds();
  const dictWeapons = Object.keys(itemNames).filter((id) => id.startsWith("Item_Weapon_") && !NON_COMBAT_DICTIONARY.has(id));
  const dictAttachments = Object.keys(itemNames).filter((id) => id.startsWith("Item_Attach_Weapon_"));

  it("every observed + dictionary weapon has a name and an official image", () => {
    const gaps: string[] = [];
    for (const id of new Set([...weapons, ...dictWeapons])) {
      if (EXCLUDED_IDS.has(id)) continue;
      const w = resolveWeapon(id);
      if (w.name === UNKNOWN_WEAPON_LABEL) gaps.push(`${id}: no name`);
      if (!(w.render || w.icon || w.hud)) gaps.push(`${id}: no image`);
    }
    expect(gaps).toEqual([]);
  });

  it("every observed + dictionary attachment has a Korean name and an official image", () => {
    const gaps: string[] = [];
    for (const id of new Set([...attachments, ...dictAttachments])) {
      const a = resolveAttachment(id);
      if (a.name === UNKNOWN_ATTACHMENT_LABEL) gaps.push(`${id}: no name`);
      else if (!/[가-힣]/.test(a.name)) gaps.push(`${id}: not Korean (${a.name})`);
      if (!(a.icon || a.hud)) gaps.push(`${id}: no image`);
      if (a.slot === "unknown") gaps.push(`${id}: no slot`);
    }
    expect(gaps).toEqual([]);
  });

  it("aliases resolve to exactly their base weapon", () => {
    for (const [id, base] of Object.entries(ALIASED_IDS)) {
      const w = resolveWeapon(id);
      const b = resolveWeapon(base);
      expect(w.name, id).toBe(b.name);
      expect(w.icon?.src ?? w.render?.src, id).toBe(b.icon?.src ?? b.render?.src);
      expect(w.icon ?? w.render, id).toBeDefined();
      expect(w.category, id).toBe(b.category);
    }
    expect(resolveWeapon("Item_Weapon_Julies_Kar98k_C").name).toBe("Kar98k");
    expect(resolveWeapon("Item_Weapon_PackageFlare_C").name).toBe(resolveWeapon("Item_Weapon_FlareGun_C").name);
  });

  it("excluded ids are recognised as non-combat", () => {
    for (const id of EXCLUDED_IDS) expect(isExcludedWeaponId(id), id).toBe(true);
    expect(isExcludedWeaponId("Item_Weapon_Kar98k_C")).toBe(false);
  });

  it("news-art items use their own official crop with recorded provenance", () => {
    const items = newsArt.items as Record<string, { local_path: string; source_url: string; source_sha256: string; sha256: string }>;
    for (const id of NEWS_ART_IDS) {
      const entry = items[id];
      expect(entry, id).toBeDefined();
      // the emergency cover flare has no official transparent art: a community-wiki render (user-approved 2026-11-02)
      const allowed = id === "Item_Weapon_CoverStructDropHandFlare_C" ? /^https:\/\/i\.namu\.wiki\// : /^https:\/\/(wstatic-prod-boc\.krafton\.com|clan\.akamai\.steamstatic\.com\/images\/27971017)\//;
      expect(entry!.source_url, id).toMatch(allowed);
      expect(entry!.source_sha256, id).toMatch(/^[0-9a-f]{64}$/);
      expect(existsSync(join(PUBLIC, entry!.local_path)), id).toBe(true);
      const img = id.startsWith("Item_Attach_") ? resolveAttachment(id).icon : resolveWeapon(id).icon;
      expect(img?.src.split("?")[0], id).toBe(entry!.local_path);
    }
  });
});
