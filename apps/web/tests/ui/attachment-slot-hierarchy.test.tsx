/**
 * @vitest-environment jsdom
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { cleanup, render, screen } from "../helpers/render";
import { afterEach, describe, expect, it } from "vitest";

import * as UI from "../../src/ui";

afterEach(cleanup);

const WEB_ROOT = join(__dirname, "..", "..");
const CSS_PATH = join(WEB_ROOT, "src", "ui", "compositions", "compositions.module.css");

const OPTIONS = [
  { id: "Item_Attach_Weapon_Muzzle_Compensator_Large_C", label: "Compensator", slot: "총구", selected: true },
  { id: "Item_Attach_Weapon_Lower_Foregrip_C", label: "Vertical Foregrip", slot: "하단 레일" },
  { id: "Item_Attach_Weapon_Magazine_Extended_Large_C", label: "Extended Mag", slot: "탄창" },
];

function renderRail() {
  const Rail = (UI as { AttachmentRail?: typeof UI.AttachmentRail }).AttachmentRail!;
  render(<Rail label="M416 파츠" options={OPTIONS} />);
}

describe("attachment equipment-slot hierarchy (corrective 2-3)", () => {
  it("marks each item as a weapon slot entry with slot-first structure", () => {
    renderRail();
    const items = document.querySelectorAll('[data-object="attachment-slot"]');
    expect(items.length).toBe(3);

    const first = items[0];
    // slot identity renders ABOVE/BEFORE the attachment identity in hierarchy
    const slotLabel = first.querySelector('[data-slot-label="true"]');
    const attachmentName = first.querySelector('[data-attachment-name="true"]');
    expect(slotLabel).toBeTruthy();
    expect(attachmentName).toBeTruthy();
    expect(
      (slotLabel!.compareDocumentPosition(attachmentName!) &
        Node.DOCUMENT_POSITION_FOLLOWING) !== 0,
    ).toBe(true);
    expect(slotLabel!.textContent).toContain("총구");
    expect(attachmentName!.textContent).toContain("Compensator");
  });

  it("keeps the official attachment image inside the slot entry", () => {
    renderRail();
    const first = document.querySelector('[data-object="attachment-slot"]');
    const img = first!.querySelector("img");
    expect(img?.getAttribute("src")).toContain("Item_Attach_Weapon_Muzzle_Compensator_Large_C.png");
  });

  it("selected slot entry carries semantic state + marker + text, not color alone", () => {
    renderRail();
    const selected = document.querySelector('[data-object="attachment-slot"][data-selected="true"]');
    expect(selected).toBeTruthy();
    const control = selected!.querySelector('[aria-pressed="true"]');
    expect(control).toBeTruthy();
    expect(selected!.querySelector('[data-selection="true"]')).toBeTruthy();
    expect(selected!.textContent).toContain("Compensator");
  });

  it("the rail reads as equipment attached to a weapon, not a generic card row", () => {
    const css = readFileSync(CSS_PATH, "utf8");
    // strip all @media blocks so only top-level rules are inspected
    const topLevel = css.replace(/@media[^{]+\{(?:[^{}]*\{[^}]*\})*[^{}]*\}/g, "");
    const entry = /\.railEntry\s*\{[^}]*\}/.exec(topLevel)?.[0] ?? "";
    expect(entry).toMatch(/flex-direction:\s*column/);
    const slotLabel = /\.railSlotLabel\s*\{[^}]*\}/.exec(topLevel)?.[0] ?? "";
    expect(slotLabel).toMatch(/text-transform:\s*uppercase/);
    expect(slotLabel).not.toMatch(/border-radius:\s*(999|50)/);
    const railBlock = /\.attachmentRail\s*\{[^}]*\}/.exec(topLevel)?.[0] ?? "";
    expect(railBlock).toMatch(/border-block-start:\s*1px solid var\(--color-weapon-stage-border\)/);
  });

  it("390 keeps 44px touch floors and no fixed-width cells", () => {
    const css = readFileSync(CSS_PATH, "utf8");
    const mobileBlock = /@media \(max-width: 767px\)\s*\{[\s\S]*?\n\}/.exec(css)?.[0] ?? "";
    expect(mobileBlock).toMatch(/\.railList\s*\{[^}]*grid-template-columns:\s*repeat\(2,\s*1fr\)/);
    const optionRule = /\.railOption\s*\{[^}]*\}/.exec(css)?.[0] ?? "";
    expect(optionRule).toMatch(/min-height:\s*calc\(var\(--space-8\) \+ var\(--space-4\)\)/);
  });

  it("keyboard control remains with accessible name per option", () => {
    renderRail();
    expect(screen.getByRole("button", { name: /총구 Compensator/ })).toBeTruthy();
    expect(screen.getByRole("button", { name: /하단 레일 Vertical Foregrip/ })).toBeTruthy();
    expect(screen.getByRole("button", { name: /탄창 Extended Mag/ })).toBeTruthy();
  });
});
