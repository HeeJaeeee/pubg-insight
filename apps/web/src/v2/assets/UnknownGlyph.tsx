import type { AttachmentSlot } from "@/v2/assets/registry";

/**
 * Abstract line glyphs for items that have no official asset.
 * Deliberately schematic (not a look-alike render) so an unknown id is never
 * mistaken for a specific real weapon or part (PRODUCT.md §6, ADR 0003).
 */
const SLOT_PATHS: Record<AttachmentSlot | "weapon", string> = {
  weapon: "M4 26h30l4-4h14v6h4v4H40l-4 8h-7l2-8H4z M16 22h14",
  upper: "M10 22h28 M16 22v-6h16v6 M24 16v-4 M24 26a4 4 0 1 0 0.01 0",
  muzzle: "M8 20h26v8H8z M34 22h6v4h-6 M14 20v8 M20 20v8 M26 20v8",
  lower: "M18 12h10l-2 24h-6z M16 12h14",
  magazine: "M18 10h12l4 26h-12z M22 16h6",
  stock: "M8 18h18l14 6v8H26l-18-6z",
  siderail: "M12 24h24 M20 24l4-8h6l-2 8",
  unknown: "M12 12h24v24H12z",
};

export function UnknownGlyph({
  kind,
  size = 40,
  className,
}: {
  kind: AttachmentSlot | "weapon";
  size?: number;
  className?: string;
}) {
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 48 48"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={SLOT_PATHS[kind]} strokeDasharray="3 2.5" opacity="0.75" />
      <text x="40" y="44" fontSize="11" fontWeight="700" fill="currentColor" stroke="none" textAnchor="middle">
        ?
      </text>
    </svg>
  );
}
