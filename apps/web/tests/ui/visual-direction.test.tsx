/**
 * @vitest-environment jsdom
 */
import { readFileSync, existsSync } from "node:fs";
import { createHash } from "node:crypto";
import { join } from "node:path";
import type { ComponentType, ReactNode } from "react";
import { cleanup, render, screen } from "../helpers/render";
import { afterEach, describe, expect, it } from "vitest";

import * as UI from "../../src/ui";
import { OFFICIAL_ASSET_REVISION } from "../../src/ui/compositions/weaponRegistry";

const WEB_ROOT = join(__dirname, "..", "..");
const REPO_ROOT = join(WEB_ROOT, "..", "..");
const ASSETS = join(WEB_ROOT, "public", "assets");
const MANIFEST_PATH = join(ASSETS, "manifest.json");
const RICH_PROVENANCE_PATH = join(ASSETS, "weapons", "rich", "provenance.json");

type WeaponStageProps = {
  weaponId: string;
  weaponName: string;
  weaponClass: string;
  usageRateLabel: string;
  killsLabel: string;
  damageLabel: string;
  placementLabel?: string;
  visual?: ReactNode;
};

type AttachmentOption = {
  id: string;
  label: string;
  slot?: string;
  selected?: boolean;
};

type AttachmentSelectorProps = {
  label: string;
  options: readonly AttachmentOption[];
  onSelect?: (id: string) => void;
};

type Contract = {
  WEAPON_REGISTRY?: readonly {
    id: string;
    displayName: string;
    weaponClass: string;
    assetPath: string;
  }[];
  WeaponVisualStage?: ComponentType<WeaponStageProps>;
  AttachmentRail?: ComponentType<AttachmentSelectorProps>;
};

const contract = UI as Contract;

afterEach(cleanup);

describe("official asset provenance contract", () => {
  it("materializes the pinned official asset manifest", () => {
    expect(existsSync(MANIFEST_PATH)).toBe(true);
    const manifest = JSON.parse(readFileSync(MANIFEST_PATH, "utf8"));
    expect(manifest.source_repository).toBe("pubg/api-assets");
    expect(manifest.source_commit).toMatch(/^[0-9a-f]{40}$/);
    expect(manifest.assets.length).toBeGreaterThanOrEqual(9);
    for (const asset of manifest.assets) {
      expect(existsSync(join(REPO_ROOT, asset.local_path))).toBe(true);
      expect(asset.upstream_blob_sha).toMatch(/^[0-9a-f]{40}$/);
      expect(asset.intended_use).toBeTruthy();
    }
  });

  it("uses only official upstream paths and real item IDs from the pinned dictionary", () => {
    const manifest = JSON.parse(readFileSync(MANIFEST_PATH, "utf8"));
    for (const asset of manifest.assets) {
      expect(asset.upstream_path).toMatch(/^Assets\//);
      expect(asset.id).toMatch(/^Item_(Weapon|Attach)_/);
    }
    const m416 = manifest.assets.find((a: { id: string }) => a.id === "Item_Weapon_HK416_C");
    expect(m416?.display_name).toBe("M416");
  });

  it("includes dictionary-attested compatibility evidence for attachments", () => {
    const manifest = JSON.parse(readFileSync(MANIFEST_PATH, "utf8"));
    const attachments = manifest.assets.filter((a: { id: string }) =>
      a.id.startsWith("Item_Attach_"),
    );
    for (const attachment of attachments) {
      expect(attachment.compatibility_evidence).toBeTruthy();
    }
  });
});

describe("weapon visual anchor contract", () => {
  it("exports the pinned weapon registry with official asset paths", () => {
    expect(Array.isArray(contract.WEAPON_REGISTRY)).toBe(true);
    const registry = contract.WEAPON_REGISTRY!;
    const ids = registry.map((w) => w.id);
    expect(ids).toContain("Item_Weapon_HK416_C");
    expect(ids).toContain("Item_Weapon_SCAR-L_C");
    expect(ids).toContain("Item_Weapon_AWM_C");
    for (const weapon of registry) {
      expect(existsSync(join(WEB_ROOT, "public", weapon.assetPath))).toBe(true);
      expect(weapon.weaponClass).toMatch(/^(AR|SR|DMR|SMG|SG|Handgun|Throwable)$/);
    }
  });

  it("renders the official weapon render as the dominant non-text visual object", () => {
    expect(typeof contract.WeaponVisualStage).toBe("function");
    const Stage = contract.WeaponVisualStage!;
    render(
      <Stage
        weaponId="Item_Weapon_HK416_C"
        weaponName="M416"
        weaponClass="AR"
        usageRateLabel="63.4%"
        killsLabel="18"
        damageLabel="1,284.5"
        placementLabel="평균 7.2위"
      />,
    );
    const img = document.querySelector<HTMLImageElement>('[data-object="weapon-visual"] img');
    expect(img).toBeTruthy();
    expect(img!.getAttribute("src")).toBe(
      `/assets/weapons/Item_Weapon_HK416_C.png?v=${OFFICIAL_ASSET_REVISION}`
    );
    expect(img!.getAttribute("alt")).toContain("M416");
  });

  it("preserves the official silhouette: aspect ratio is locked, object-fit never crops", () => {
    const manifest = JSON.parse(readFileSync(MANIFEST_PATH, "utf8"));
    const m416 = manifest.assets.find((a: { id: string }) => a.id === "Item_Weapon_HK416_C");
    const [w, h] = m416.natural_size;
    expect(w / h).toBeGreaterThan(3);
    expect(w / h).toBeLessThan(4);

    const css = readFileSync(
      join(WEB_ROOT, "src", "ui", "compositions", "compositions.module.css"),
      "utf8",
    );
    expect(css).toMatch(/object-fit:\s*contain/);
    expect(css).not.toMatch(/object-fit:\s*(cover|fill)/);
  });
});

describe("attachment rail contract", () => {
  it("renders attachment identity as thumbnail + name + slot with selection semantics", () => {
    expect(typeof contract.AttachmentRail).toBe("function");
    const Rail = contract.AttachmentRail!;
    render(
      <Rail
        label="M416 파츠"
        options={[
          {
            id: "Item_Attach_Weapon_Muzzle_Compensator_Large_C",
            label: "Compensator",
            slot: "총구",
            selected: true,
          },
          { id: "Item_Attach_Weapon_Lower_Foregrip_C", label: "Vertical Foregrip", slot: "하단 레일" },
          { id: "Item_Attach_Weapon_Magazine_Extended_Large_C", label: "Extended Mag", slot: "탄창" },
        ]}
      />,
    );

    const rail = document.querySelector('[data-object="attachment-rail"]');
    expect(rail).toBeTruthy();

    const imgs = rail!.querySelectorAll("img");
    expect(imgs.length).toBe(3);
    imgs.forEach((img) => {
      expect(img.getAttribute("src")).toContain("Item_Attach_");
      expect(img.getAttribute("src")).toBe(
        `/assets/attachments/${img.getAttribute("src")!.split("/").at(-1)!.split("?")[0]}?v=${OFFICIAL_ASSET_REVISION}`
      );
    });

    const selected = rail!.querySelector('[aria-pressed="true"], [aria-selected="true"]');
    expect(selected).toBeTruthy();
    expect(selected!.textContent).toContain("Compensator");
    const selectedCheck = selected!.querySelector('[data-selection="true"], [aria-hidden="true"]');
    expect(selectedCheck).toBeTruthy();
  });

  it("exposes each option as a keyboard-operable control with an accessible name", () => {
    const Rail = contract.AttachmentRail!;
    render(
      <Rail
        label="M416 파츠"
        options={[
          {
            id: "Item_Attach_Weapon_Muzzle_Compensator_Large_C",
            label: "Compensator",
            slot: "총구",
            selected: true,
          },
          { id: "Item_Attach_Weapon_Lower_Foregrip_C", label: "Vertical Foregrip", slot: "하단 레일" },
        ]}
      />,
    );
    expect(screen.getByRole("button", { name: /Compensator/ })).toBeTruthy();
    expect(screen.getByRole("button", { name: /Vertical Foregrip/ })).toBeTruthy();
  });
});

describe("anti-placeholder floor", () => {
  it("no non-official images and no decorative placeholder shapes in composition assets", () => {
    const walk = (dir: string): string[] => {
      const { readdirSync, statSync } = require("node:fs") as typeof import("node:fs");
      const out: string[] = [];
      for (const entry of readdirSync(dir)) {
        const full = join(dir, entry);
        // public/assets/v2 (incl. ~10k map tiles) is verified by its own manifests; not walked here
        if (full === join(ASSETS, "v2")) continue;
        if (statSync(full).isDirectory()) out.push(...walk(full));
        else out.push(full);
      }
      return out;
    };
    // ADR 0003 §6: public/assets/v2 carries its own pinned sha256 manifest, verified file-by-file
    // in tests/v2/registry.test.ts ("every local file matches its recorded sha256 and size").
    const files = walk(ASSETS).filter((f) => !f.startsWith(join(ASSETS, "v2")));
    const richRoot = join(ASSETS, "weapons", "rich");
    for (const file of files) {
      const allowedLegacy = file.endsWith(".png") || file === MANIFEST_PATH;
      const allowedRich = file.startsWith(richRoot) &&
        (file.endsWith(".webp") || file === RICH_PROVENANCE_PATH);
      expect(allowedLegacy || allowedRich).toBe(true);
    }

    const manifest = JSON.parse(readFileSync(MANIFEST_PATH, "utf8"));
    const attested = new Set(
      manifest.assets.map((a: { local_path: string }) => join(REPO_ROOT, a.local_path)),
    );
    const pngImages = files.filter((f) => f.endsWith(".png"));
    expect(pngImages.length).toBe(attested.size);
    for (const image of pngImages) expect(attested.has(image)).toBe(true);

    const richProvenance = JSON.parse(readFileSync(RICH_PROVENANCE_PATH, "utf8"));
    expect(richProvenance.runtime_hotlinking).toBe(false);
    const richByPath = new Map(
      Object.values(richProvenance.items).map((item: any) => [
        join(WEB_ROOT, "public", item.local_path),
        item,
      ]),
    );
    const richImages = files.filter((f) => f.endsWith(".webp"));
    expect(richImages.length).toBe(richByPath.size);
    for (const image of richImages) {
      const evidence = richByPath.get(image) as any;
      expect(evidence).toBeDefined();
      expect(String(evidence.source_url)).toMatch(/^https:\/\/wstatic-prod\.pubg\.com\//);
      expect(createHash("sha256").update(readFileSync(image)).digest("hex")).toBe(evidence.sha256);
    }
  });
});
