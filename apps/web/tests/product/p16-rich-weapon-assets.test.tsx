/**
 * @vitest-environment jsdom
 */
import { cleanup, render, screen } from "../helpers/render";
import React from "react";
import { afterEach, describe, expect, it } from "vitest";
import {
  richWeaponAssetById,
  weaponAssetById,
  weaponIdentityById,
} from "@/ui/compositions/weaponRegistry";
import { WeaponVisualStage } from "@/ui/compositions/WeaponVisualStage";

afterEach(() => cleanup());

describe("P16 rich official weapon assets", () => {
  it("keeps telemetry icon fallback while preferring a richer local M416 render", () => {
    expect(weaponAssetById("Item_Weapon_HK416_C")).toContain(
      "/assets/weapons/Item_Weapon_HK416_C.png"
    );
    expect(richWeaponAssetById("Item_Weapon_HK416_C")).toContain(
      "/assets/weapons/rich/m416.webp"
    );
  });

  it("keeps the canonical component default on the pinned legacy M416 render", () => {
    render(
      <WeaponVisualStage
        weaponId="Item_Weapon_HK416_C"
        weaponName="M416"
        weaponClass="AR"
        usageRateLabel="63.4%"
        killsLabel="18"
        damageLabel="1,284.5"
      />
    );

    expect(screen.getByRole("img", { name: "M416 공식 렌더" }).getAttribute("src")).toContain(
      "/assets/weapons/Item_Weapon_HK416_C.png"
    );
  });

  it("maps the telemetry M416 id to the same truthful M416 identity and official rich render", () => {
    expect(weaponIdentityById("Item_Weapon_M416_C")?.displayName).toBe("M416");
    expect(richWeaponAssetById("Item_Weapon_M416_C")).toContain(
      "/assets/weapons/rich/m416.webp"
    );

    render(
      <WeaponVisualStage
        weaponId="Item_Weapon_M416_C"
        weaponName="M416"
        weaponClass="AR"
        usageRateLabel="100%"
        killsLabel="1"
        damageLabel="37.5"
        preferRichVisual
      />
    );

    expect(screen.getByRole("img", { name: "M416 공식 렌더" }).getAttribute("src")).toContain(
      "/assets/weapons/rich/m416.webp"
    );
  });

  it("fills the known JS9 api-assets gap with an official local PUBG.com render", () => {
    expect(weaponAssetById("Item_Weapon_JS9_C")).toBeUndefined();
    expect(richWeaponAssetById("Item_Weapon_JS9_C")).toContain(
      "/assets/weapons/rich/js9.webp"
    );

    render(
      <WeaponVisualStage
        weaponId="Item_Weapon_JS9_C"
        weaponName="JS9"
        weaponClass="SMG"
        usageRateLabel="25%"
        killsLabel="4"
        damageLabel="520"
        preferRichVisual
      />
    );

    const image = screen.getByRole("img", { name: "JS9 공식 렌더" });
    expect(image.getAttribute("src")).toContain("/assets/weapons/rich/js9.webp");
  });
});
