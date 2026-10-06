import { describe, expect, it } from "vitest";

import nextConfig from "../../next.config";
import {
  OFFICIAL_ASSET_REVISION,
  OFFICIAL_RICH_WEAPON_REVISION,
  officialAssetUrl,
  richWeaponAssetById,
} from "../../src/ui/compositions/weaponRegistry";

describe("official asset cache policy", () => {
  it("versions only local official asset paths and is idempotent", () => {
    const raw = "/assets/weapons/Item_Weapon_HK416_C.png";
    const versioned = `${raw}?v=${OFFICIAL_ASSET_REVISION}`;

    expect(officialAssetUrl(raw)).toBe(versioned);
    expect(officialAssetUrl(versioned)).toBe(versioned);
    expect(officialAssetUrl("https://example.invalid/image.png")).toBe(
      "https://example.invalid/image.png"
    );
  });

  it("grants one-year immutable caching only for the exact pinned revision query", async () => {
    expect(nextConfig.headers).toBeTypeOf("function");
    const rules = await nextConfig.headers!();

    const assetRule = rules.find((rule) => rule.source === "/assets/:path*");
    expect(assetRule).toBeDefined();
    expect(assetRule?.has).toEqual([
      {
        type: "query",
        key: "v",
        value: OFFICIAL_ASSET_REVISION,
      },
    ]);
    expect(assetRule?.headers).toContainEqual({
      key: "Cache-Control",
      value: "public, max-age=31536000, immutable",
    });
  });
  it("grants the separately pinned PUBG.com rich weapon revision immutable caching", async () => {
    const rich = richWeaponAssetById("Item_Weapon_HK416_C");
    expect(rich).toBe(`/assets/weapons/rich/m416.webp?v=${OFFICIAL_RICH_WEAPON_REVISION}`);

    const rules = await nextConfig.headers!();
    const richRule = rules.find((rule) => rule.source === "/assets/weapons/rich/:path*");
    expect(richRule?.has).toEqual([
      { type: "query", key: "v", value: OFFICIAL_RICH_WEAPON_REVISION },
    ]);
    expect(richRule?.headers).toContainEqual({
      key: "Cache-Control",
      value: "public, max-age=31536000, immutable",
    });
  });

});
