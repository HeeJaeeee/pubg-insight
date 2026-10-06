/**
 * Attachment slot anchor coordinates on the rich pubg.com weapon renders
 * (1600×1096 canvas, weapon drawn on the shared muzzle-upper-left diagonal).
 *
 * Values are percentages of the render box (x from left, y from top), authored
 * from 10%-grid contact sheets (tools/contact_sheet.mjs). Every firearm render
 * defines all five physical mount points; a chip is only drawn for slots the
 * player's data actually contains. Items without a rich render (or with no
 * mount points, e.g. melee/throwables) place their slot chips in the stage's
 * in-frame slot bay instead of guessed coordinates.
 */
import type { AttachmentSlot } from "@/v2/assets/registry";

export type SlotAnchor = readonly [x: number, y: number];
export type AnchoredSlot = Exclude<AttachmentSlot, "unknown" | "siderail">;
export type WeaponAnchors = Readonly<Record<AnchoredSlot, SlotAnchor>>;

const A = (
  muzzle: SlotAnchor,
  upper: SlotAnchor,
  lower: SlotAnchor,
  magazine: SlotAnchor,
  stock: SlotAnchor,
): WeaponAnchors => ({ muzzle, upper, lower, magazine, stock });

export const SLOT_ANCHORS_BY_RENDER: Readonly<Record<string, WeaponAnchors>> = {
  // AR
  m416: A([15, 27], [52, 33], [37, 37], [47, 56], [80, 56]),
  beryl_m762: A([17, 28], [57, 33], [37, 38], [43, 55], [79, 57]),
  akm: A([16, 28], [46, 32], [37, 38], [44, 55], [80, 58]),
  aug_a3: A([25, 29], [45, 34], [33, 38], [56, 55], [76, 52]),
  "scar-l": A([17, 28], [52, 34], [35, 38], [46, 55], [81, 60]),
  ace32: A([16, 28], [50, 33], [36, 38], [45, 57], [82, 60]),
  m16a4: A([15, 27], [62, 39], [42, 43], [53, 58], [83, 58]),
  g36c: A([22, 29], [50, 33], [29, 37], [44, 56], [79, 59]),
  qbz95: A([20, 29], [46, 33], [31, 38], [58, 59], [79, 49]),
  k2: A([16, 28], [56, 37], [35, 35], [48, 55], [82, 55]),
  famas_g2: A([21, 26], [40, 24], [35, 40], [61, 58], [77, 52]),
  mk47_mutant: A([17, 26], [50, 37], [31, 34], [47, 55], [81, 58]),
  groza: A([25, 28], [45, 23], [27, 39], [49, 58], [74, 49]),
  // DMR
  mini14: A([15, 26], [48, 34], [38, 37], [51, 50], [83, 61]),
  slr: A([14, 27], [55, 36], [37, 40], [54, 52], [82, 60]),
  sks: A([16, 28], [48, 33], [36, 40], [47, 53], [82, 60]),
  mk12: A([15, 26], [58, 37], [23, 36], [50, 52], [83, 55]),
  mk14: A([17, 26], [50, 40], [27, 36], [49, 54], [82, 61]),
  vss: A([19, 28], [56, 33], [40, 40], [47, 50], [80, 62]),
  dragunov: A([15, 27], [58, 42], [44, 39], [56, 53], [84, 60]),
  // SR
  kar98k: A([16, 25], [45, 36], [31, 34], [62, 49], [82, 63]),
  m24: A([15, 26], [58, 40], [46, 40], [62, 52], [82, 61]),
  awm: A([16, 27], [50, 40], [40, 42], [60, 53], [83, 57]),
  win94: A([17, 26], [46, 31], [35, 34], [58, 43], [81, 58]),
  lynx_amr: A([16, 27], [46, 36], [40, 40], [65, 58], [83, 54]),
  // SMG
  ump45: A([23, 27], [42, 33], [29, 43], [33, 56], [73, 56]),
  tommy_gun: A([20, 26], [58, 43], [31, 30], [45, 58], [77, 61]),
  micro_uzi: A([32, 30], [50, 30], [40, 41], [46, 64], [67, 40]),
  vector: A([22, 27], [44, 29], [36, 46], [38, 58], [76, 64]),
  mp5k: A([32, 29], [54, 33], [38, 35], [42, 63], [67, 44]),
  mp9: A([25, 26], [54, 32], [44, 42], [58, 66], [74, 41]),
  p90: A([22, 35], [48, 26], [38, 46], [60, 46], [75, 60]),
  js9: A([26, 28], [42, 26], [34, 41], [49, 58], [72, 48]),
  // SG
  s12k: A([16, 27], [48, 34], [36, 39], [48, 54], [82, 57]),
  s1897: A([17, 26], [54, 39], [37, 36], [50, 42], [82, 63]),
  s686: A([16, 27], [52, 43], [44, 43], [60, 50], [82, 63]),
  dbs: A([20, 29], [48, 33], [27, 46], [50, 58], [78, 56]),
  sawed_off: A([22, 29], [46, 43], [35, 35], [60, 52], [75, 64]),
  o12: A([23, 29], [42, 29], [38, 40], [34, 61], [75, 50]),
  // LMG
  m249: A([18, 29], [44, 31], [29, 37], [47, 49], [78, 57]),
  mg3: A([16, 29], [50, 40], [27, 38], [57, 53], [83, 55]),
  rpd: A([16, 26], [52, 39], [34, 37], [50, 54], [82, 59]),
  // HG
  p18c: A([35, 27], [50, 29], [44, 43], [57, 61], [65, 43]),
  p92: A([33, 28], [50, 29], [44, 43], [57, 63], [65, 43]),
  deagle: A([33, 28], [50, 33], [48, 45], [57, 63], [65, 45]),
  r1895: A([33, 26], [50, 34], [46, 43], [54, 40], [65, 61]),
  skorpion: A([34, 28], [50, 31], [45, 43], [43, 64], [64, 40]),
  stun_gun: A([32, 32], [48, 29], [46, 43], [58, 61], [65, 43]),
  // special
  crossbow: A([19, 25], [60, 39], [48, 40], [67, 50], [80, 65]),
  m79: A([35, 42], [39, 22], [46, 48], [54, 50], [64, 56]),
  panzerfaust: A([18, 32], [33, 36], [58, 46], [50, 49], [81, 58]),
  mortar: A([46, 23], [53, 43], [40, 58], [56, 52], [60, 67]),
};

/** Extracts the rich render slug from a registry render src (e.g. "/assets/weapons/rich/m416.webp?v=…" → "m416"). */
export function renderSlug(src: string | undefined): string | null {
  if (!src) return null;
  const match = /\/rich\/([^/?]+)\.webp/.exec(src);
  return match ? match[1]! : null;
}

export function anchorsForRender(src: string | undefined): WeaponAnchors | null {
  const slug = renderSlug(src);
  return slug ? SLOT_ANCHORS_BY_RENDER[slug] ?? null : null;
}
