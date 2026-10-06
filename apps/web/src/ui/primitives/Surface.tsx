"use client";

/**
 * PUBG Insight Surface primitive.
 *
 * A named content region over the governed surface tokens. Sections are
 * structurally necessary containers only — not decorative card grids.
 */

import { useId } from "react";
import type { ReactNode } from "react";

import styles from "@/ui/primitives/primitives.module.css";

export interface SurfaceProps {
  /** Accessible region name (rendered as heading). */
  title: string;
  /** Heading level for the region name. */
  level?: 2 | 3;
  children: ReactNode;
}

export function Surface({ title, level = 2, children }: SurfaceProps) {
  const Heading = (level === 2 ? "h2" : "h3") as "h2" | "h3";
  const reactId = useId();
  const headingId = `surface-${reactId.replace(/:/g, "")}`;
  return (
    <section aria-labelledby={headingId} className={styles.surface}>
      <Heading id={headingId} className="t-title">
        {title}
      </Heading>
      {children}
    </section>
  );
}

Surface.displayName = "Surface";
