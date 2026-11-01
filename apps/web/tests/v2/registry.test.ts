import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import {
  UNKNOWN_ATTACHMENT_LABEL,
  UNKNOWN_WEAPON_LABEL,
  attachmentSlotOf,
  isCombatWeapon,
  resolveAttachment,
  resolveGameMode,
  resolveMap,
  resolveRank,
  resolveWeapon,
  weaponCategoryRank,
} from "../../src/v2/assets/registry";

const WEB_ROOT = join(__dirname, "..", "..");
const PUBLIC = join(WEB_ROOT, "public");

describe("v2 asset registry — weapons", () => {
  it("resolves a known main weapon with official name, class, and local images", () => {
    const m416 = resolveWeapon("Item_Weapon_HK416_C");
    expect(m416.known).toBe(true);
    expect(m416.name).toBe("M416");
    expect(m416.category).toBe("main");
    expect(m416.weaponClass).toBe("AR");
    expect(m416.render?.src).toMatch(/^\/assets\/weapons\/rich\/m416\.webp\?v=/);
    expect(m416.icon?.src).toMatch(/^\/assets\/v2\/Item\/Weapon\/Main\/Item_Weapon_HK416_C\.(png|webp)\?v=32b13b5/);
  });

  it("names previously-unknown dictionary weapons instead of showing the unknown label", () => {
    for (const id of ["Item_Weapon_Kar98k_C", "Item_Weapon_BerylM762_C", "Item_Weapon_MG3_C", "Item_Weapon_Molotov_C"]) {
      const weapon = resolveWeapon(id);
      expect(weapon.known, id).toBe(true);
      expect(weapon.name, id).not.toBe(UNKNOWN_WEAPON_LABEL);
    }
  });

  it("classifies throwables away from combat weapons and ranks them after guns", () => {
    const grenade = resolveWeapon("Item_Weapon_Grenade_C");
    const kar = resolveWeapon("Item_Weapon_Kar98k_C");
    expect(grenade.category).toBe("throwable");
    expect(isCombatWeapon(grenade)).toBe(false);
    expect(isCombatWeapon(kar)).toBe(true);
    expect(weaponCategoryRank(kar)).toBeLessThan(weaponCategoryRank(grenade));
  });

  it("never substitutes an asset for an unknown weapon id", () => {
    const unknown = resolveWeapon("Item_Weapon_DefinitelyNotReal_C");
    expect(unknown.known).toBe(false);
    expect(unknown.name).toBe(UNKNOWN_WEAPON_LABEL);
    expect(unknown.render).toBeUndefined();
    expect(unknown.icon).toBeUndefined();
    expect(unknown.hud).toBeUndefined();
    expect(unknown.category).toBe("utility");
  });
});

describe("v2 asset registry — attachments, maps, ranks, modes", () => {
  it("derives attachment slots from telemetry ids", () => {
    expect(attachmentSlotOf("Item_Attach_Weapon_Upper_ACOG_01_C")).toBe("upper");
    expect(attachmentSlotOf("Item_Attach_Weapon_Muzzle_Compensator_Large_C")).toBe("muzzle");
    expect(attachmentSlotOf("Item_Attach_Weapon_Lower_AngledForeGrip_C")).toBe("lower");
    expect(attachmentSlotOf("Item_Attach_Weapon_Magazine_ExtendedQuickDraw_Large_C")).toBe("magazine");
    expect(attachmentSlotOf("Item_Attach_Weapon_Stock_AR_Composite_C")).toBe("stock");
    expect(attachmentSlotOf("Something_Else")).toBe("unknown");
  });

  it("resolves known attachments and keeps unknown ones image-less", () => {
    const acog = resolveAttachment("Item_Attach_Weapon_Upper_ACOG_01_C");
    expect(acog.known).toBe(true);
    expect(acog.name).toBe("4배율 스코프");
    expect(acog.nameEn).toBe("4x ACOG Scope");
    expect(acog.icon?.src).toMatch(/^\/assets\/v2\/(catalog\/add-on|Item\/Attachment)\//);
    const unknown = resolveAttachment("Item_Attach_Weapon_Upper_NotReal_C");
    expect(unknown.known).toBe(false);
    expect(unknown.name).toBe(UNKNOWN_ATTACHMENT_LABEL);
    expect(unknown.icon).toBeUndefined();
  });

  it("maps telemetry map keys to official art", () => {
    const erangel = resolveMap("Baltic_Main");
    expect(erangel.name).toBe("Erangel");
    expect(erangel.nameKo).toBe("에란겔");
    expect(erangel.art?.src).toMatch(/Erangel_Main_No_Text_Low_Res\.webp/);
    expect(erangel.selection?.src).toMatch(/MapSelection\/Erangel\.webp/);
    const unknown = resolveMap("Nowhere_Main");
    expect(unknown.known).toBe(false);
    expect(unknown.art).toBeUndefined();
  });

  it("resolves rank insignias; Crystal/Survivor use their own 36.1 art, never a borrowed tier", () => {
    const plat = resolveRank("Platinum-3");
    expect(plat.ranked).toBe(true);
    expect(plat.label).toBe("PLATINUM III");
    expect(plat.insignia?.src).toMatch(/Insignias\/Platinum-3\.webp/);
    const master = resolveRank(null, "Master");
    expect(master.insignia?.src).toMatch(/Insignias\/Master\.webp/);
    const crystal = resolveRank("Crystal-2");
    expect(crystal.ranked).toBe(true);
    expect(crystal.labelKo).toBe("크리스탈 2");
    expect(crystal.insignia?.src).toMatch(/news-art\/Insignia_Crystal-2\.webp/);
    expect(resolveRank("Crystal").insignia?.src).toMatch(/news-art\/Insignia_Crystal-1\.webp/);
    // backend label for single-division tiers is the bare tier name
    const survivor = resolveRank("Survivor", "Survivor");
    expect(survivor.labelKo).toBe("서바이버");
    expect(survivor.insignia?.src).toMatch(/news-art\/Insignia_Survivor\.webp/);
    expect(resolveRank("Emerald-1").insignia).toBeUndefined();
    const none = resolveRank(null, null);
    expect(none.ranked).toBe(false);
    expect(none.insignia?.src).toMatch(/Unranked/);
  });

  it("labels game modes in Korean", () => {
    expect(resolveGameMode("squad-fpp").labelKo).toBe("스쿼드 1인칭");
    expect(resolveGameMode("duo").labelKo).toBe("듀오");
  });
});

describe("v2 asset manifest provenance", () => {
  const manifestPath = join(PUBLIC, "assets", "v2", "manifest.json");
  const manifest = JSON.parse(readFileSync(manifestPath, "utf8")) as {
    source_commit: string;
    entries: Array<{ local_path: string; sha256: string; bytes: number; kind: string; source_path: string }>;
  };

  it("is pinned to the audited api-assets commit and excludes brand/team art", () => {
    expect(manifest.source_commit).toBe("32b13b51128b8d8909ae5e77f3b833e01230b24d");
    expect(manifest.entries.length).toBeGreaterThan(500);
    for (const entry of manifest.entries) {
      expect(entry.source_path).not.toMatch(/^Assets\/(Logos|Teams)\//);
      expect(entry.source_path).not.toMatch(/deprecated/i);
    }
  });

  it("every local file matches its recorded sha256 and size", () => {
    const mismatches: string[] = [];
    for (const entry of manifest.entries) {
      const file =
        entry.kind === "image"
          ? join(PUBLIC, ...entry.local_path.split("/").filter(Boolean))
          : join(WEB_ROOT, "..", "..", ...entry.local_path.split("/"));
      if (!existsSync(file)) {
        mismatches.push(`missing ${entry.local_path}`);
        continue;
      }
      const buffer = readFileSync(file);
      const digest = createHash("sha256").update(buffer).digest("hex");
      if (digest !== entry.sha256 || buffer.length !== entry.bytes) mismatches.push(entry.local_path);
    }
    expect(mismatches).toEqual([]);
  });
});

describe("Korean-client display names", () => {
  it("keeps model designations and localizes descriptive names", () => {
    expect(resolveWeapon("Item_Weapon_AK47_C").name).toBe("AKM");
    expect(resolveWeapon("Item_Weapon_M24_C").name).toBe("M24");
    expect(resolveWeapon("Item_Weapon_AUG_C").name).toBe("AUG");
    expect(resolveWeapon("Item_Weapon_PanzerFaust100M_C").name).toBe("판처파우스트");
    expect(resolveWeapon("Item_Weapon_BerylM762_C").name).toBe("베릴 M762");
    expect(resolveWeapon("Item_Weapon_Grenade_C").name).toBe("수류탄");
    expect(resolveWeapon("Item_Weapon_FAMASG2_C").name).toBe("FAMAS");
  });

  it("localizes attachments and keeps the compatibility suffix", () => {
    expect(resolveAttachment("Item_Attach_Weapon_Magazine_ExtendedQuickDraw_Medium_C").name).toBe("대용량 퀵드로우 탄창(권총, SMG)");
    expect(resolveAttachment("Item_Attach_Weapon_Muzzle_Compensator_Large_C").name).toBe("보정기(AR, DMR, O12, S12K)");
    expect(resolveAttachment("Item_Attach_Weapon_Stock_SniperRifle_CheekPad_C").name).toBe("칙패드");
  });

  it("every firearm with a rich render has a Korean name and all five mount points", async () => {
    const { SLOT_ANCHORS_BY_RENDER, renderSlug } = await import("../../src/v2/assets/slotAnchors");
    const { WEAPON_NAME_KO } = await import("../../src/v2/assets/names.ko");
    const gunIds = Object.keys(WEAPON_NAME_KO).filter((id) => {
      const w = resolveWeapon(id);
      return w.render && (w.category === "main" || w.category === "handgun" || w.weaponClass === "SPECIAL");
    });
    expect(gunIds.length).toBeGreaterThan(45);
    const missing: string[] = [];
    for (const id of gunIds) {
      const slug = renderSlug(resolveWeapon(id).render!.src)!;
      const anchors = SLOT_ANCHORS_BY_RENDER[slug];
      if (!anchors) missing.push(`${id} (${slug})`);
      else for (const s of ["muzzle", "upper", "lower", "magazine", "stock"] as const) if (!anchors[s]) missing.push(`${id}.${s}`);
    }
    expect(missing).toEqual([]);
  });

  it("unknown ids never get a Korean guess", () => {
    expect(resolveWeapon("Item_Weapon_FutureNotInDictionary_C").name).toBe(UNKNOWN_WEAPON_LABEL);
    expect(resolveAttachment("Item_Attach_Weapon_Lower_NotAGrip_C").name).toBe(UNKNOWN_ATTACHMENT_LABEL);
    expect(resolveAttachment("Item_Attach_Weapon_Lower_NotAGrip_C").slotLabel).toBe("손잡이");
    // parts newer than api-assets resolve from the official catalog
    expect(resolveAttachment("Item_Attach_Weapon_Lower_TiltedGrip_C").name).toBe("틸티드 그립");
    expect(resolveAttachment("Item_Attach_Weapon_Muzzle_AR_MuzzleBrake_C").name).toMatch(/^제동기/);
    expect(resolveAttachment("Item_Attach_Weapon_Upper_DualOptic_4x1x_C").name).toBe("하이브리드 스코프");
  });
});
