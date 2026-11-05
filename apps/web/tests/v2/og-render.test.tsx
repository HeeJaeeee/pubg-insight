import { describe, expect, it } from "vitest";

import { asset, attachmentImage, fallbackCard, ogItemId, ogLocale, ogPlatform, ogPlayerName, ogResponse, tr } from "@/og/render";
import { renderPng } from "../helpers/og";

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47]);

describe("og renderer", () => {
  it("an outage with no remembered card answers 503 uncached, never a branded stand-in", async () => {
    const response = await ogResponse(fallbackCard("ko", "p"), { complete: false, key: "/outage-never-seen", transient: true });
    expect(response.status).toBe(503);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(response.headers.get("content-type")).not.toBe("image/png");
  });

  it("renders the branded fallback card as a cacheable 1200x630 PNG in both locales", async () => {
    for (const locale of ["ko", "en"] as const) {
      const response = await ogResponse(fallbackCard(locale), { complete: false });
      expect(response.headers.get("content-type")).toBe("image/png");
      expect(response.headers.get("cache-control")).toBe("public, max-age=60");
      const png = await renderPng(`fallback-${locale}`, response);
      expect(png.subarray(0, 4).equals(PNG_SIGNATURE)).toBe(true);
      expect(png.readUInt32BE(16)).toBe(1200);
      expect(png.readUInt32BE(20)).toBe(630);
    }
  });

  it("serves ?download=1 as an attachment with a sanitised file name", async () => {
    const response = await ogResponse(fallbackCard("ko"), { complete: true, download: 'a/b"c' });
    expect(response.headers.get("content-disposition")).toBe('attachment; filename="a_b_c.png"');
    expect(response.headers.get("cache-control")).toContain("max-age=600");
  });

  it("accepts only supported platforms, ASCII nicknames and telemetry ids", () => {
    expect(ogPlatform("steam")).toBe("steam");
    expect(ogPlatform("pc")).toBeNull();
    expect(ogPlayerName("TGLTN")).toBe("TGLTN");
    expect(ogPlayerName("a".repeat(41))).toBeNull();
    expect(ogPlayerName("<script>")).toBeNull();
    expect(ogPlayerName(null)).toBeNull();
    expect(ogItemId("Item_Weapon_HK416_C")).toBe("Item_Weapon_HK416_C");
    expect(ogItemId("../etc")).toBeNull();
    expect(ogLocale("en")).toBe("en");
    expect(ogLocale("fr")).toBe("ko");
  });

  it("reads public assets as data URIs and refuses paths outside public/", async () => {
    expect(await asset("/og/maps/Erangel.jpg")).toMatch(/^data:image\/jpeg;base64,/);
    expect(await asset("/../package.json")).toBeNull();
    expect(await asset("/assets/v2/Maps/Erangel_Main_No_Text_Low_Res.webp")).toBeNull();
  });

  it("translates card copy with the shared English messages", () => {
    expect(tr("ko", "착지 지점")).toBe("착지 지점");
    expect(tr("en", "착지 지점")).not.toBe("착지 지점");
  });

  it("finds an icon for parts without a PNG (muzzle brake, RMR, bullet loops) via the derived PNG copies", async () => {
    const { resolveAttachment } = await import("@/v2/assets/registry");
    for (const id of ["Item_Attach_Weapon_Muzzle_AR_MuzzleBrake_C", "Item_Attach_Weapon_Upper_DualOptic_4x1x_C", "Item_Attach_Weapon_SideRail_DotSight_RMR_C", "Item_Attach_Weapon_Stock_Shotgun_BulletLoops_C", "Item_Attach_Weapon_Lower_AngledForeGrip_C"]) {
      const a = resolveAttachment(id);
      expect(await attachmentImage(id, a.icon?.src ?? a.hud?.src), id).toMatch(/^data:image\/png;base64,/);
    }
  });

  it("renders concurrent cards one at a time and still answers each with a PNG", async () => {
    const responses = await Promise.all([0, 1, 2].map(() => ogResponse(fallbackCard("ko"), { complete: false })));
    for (const r of responses) expect(r.headers.get("content-type")).toBe("image/png");
  });
});
