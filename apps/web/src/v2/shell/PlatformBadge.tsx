import { useTranslations } from "@/i18n/useTranslations";
import type { CSSProperties } from "react";

import { PLATFORMS, platformOption } from "@/v2/shell/platforms";
import styles from "@/v2/shell/platformBadge.module.css";

/**
 * Platform shown as its mark (the same marks as the platform picker) instead of a text label.
 * The platform name stays available to assistive tech and as a tooltip.
 */
export function PlatformBadge({ platform, size = 22, className }: { platform: string; size?: number; className?: string }) {
    const t = useTranslations();
  const known = PLATFORMS.some((p) => p.value === platform);
  const option = platformOption(platform);
  if (!known) {
    return <span className={`${styles.text} ${className ?? ""}`}>{platform.toUpperCase()}</span>;
  }
  return (
    <span
      className={`${styles.badge} ${className ?? ""}`}
      role="img"
      aria-label={t(option.label)}
      title={t(option.label)}
      data-platform={option.value}
      style={{ "--v2-mark": `url("${option.mark}")`, "--v2-mark-size": `${size}px` } as CSSProperties}
    />
  );
}
