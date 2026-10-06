/**
 * Searchable PUBG platforms (Stadia omitted: the service shut down on 2023-01-18).
 * Marks are the ones pubg.com uses in its own platform list (tools/import_platform_icons.mjs).
 */
import icons from "@/v2/assets/platform-icons.generated.json";

export interface PlatformOption {
  value: "steam" | "kakao" | "xbox" | "psn";
  label: string;
  mark: string;
}

const ICONS = icons.icons as Record<PlatformOption["value"], { local_path: string; sha256: string }>;
const mark = (value: PlatformOption["value"]) => `${ICONS[value].local_path}?v=${ICONS[value].sha256.slice(0, 12)}`;

export const PLATFORMS: readonly PlatformOption[] = [
  { value: "steam", label: "Steam", mark: mark("steam") },
  { value: "kakao", label: "Kakao", mark: mark("kakao") },
  { value: "xbox", label: "Xbox", mark: mark("xbox") },
  { value: "psn", label: "PlayStation", mark: mark("psn") },
];

export function platformOption(value: string): PlatformOption {
  return PLATFORMS.find((p) => p.value === value) ?? PLATFORMS[0]!;
}
