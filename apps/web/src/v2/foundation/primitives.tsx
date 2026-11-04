import { useTranslations } from "@/i18n/useTranslations";
import type {
  ButtonHTMLAttributes,
  ElementType,
  HTMLAttributes,
  InputHTMLAttributes,
  ReactNode,
  Ref,
} from "react";

import styles from "@/v2/foundation/primitives.module.css";

function cx(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(" ");
}

/* ----------------------------------------------------------------- Stage */

export interface StageProps extends HTMLAttributes<HTMLDivElement> {
  /** Adds the perspective floor grid under the object. */
  floor?: boolean;
  /** Adds the scanline overlay (weapon inspect only). */
  scanlines?: boolean;
  /** Edge vignette over the content (off for text-led stages such as the Match hero). */
  vignette?: boolean;
  /** Spotlight cone behind an inspected object. Off for text-led heroes (Compare, Leaderboard, Match). */
  spotlight?: boolean;
  /** Dark island in the light theme (photo heroes); plain paper otherwise. */
  dark?: boolean;
  /** Ref for the light-sweep layer driven by the motion boundary. */
  sweepRef?: Ref<HTMLDivElement>;
  children?: ReactNode;
}

/** Lit inspection stage: spotlight, cone, floor, reflection pool, vignette (ART_DIRECTION §5). */
export function Stage({ floor = true, scanlines = false, vignette = true, spotlight = true, dark = false, sweepRef, className, children, ...rest }: StageProps) {
  return (
    <div className={cx(styles.stage, className)} data-v2-stage="" data-v2-dark={dark ? "" : undefined} data-spot={spotlight ? undefined : "off"} {...rest}>
      {floor ? <div className={styles.floor} aria-hidden="true" /> : null}
      <div className={styles.pool} aria-hidden="true" />
      <div className={styles.stageContent}>{children}</div>
      {scanlines ? <div className={styles.scanlines} aria-hidden="true" /> : null}
      {vignette ? <div className={styles.vignette} aria-hidden="true" /> : null}
      {sweepRef ? <div ref={sweepRef} className={styles.sweep} aria-hidden="true" data-v2-sweep="" /> : null}
    </div>
  );
}

/* ----------------------------------------------------------------- Panel */

export interface PanelProps extends HTMLAttributes<HTMLElement> {
  as?: ElementType;
  chamfer?: "none" | "tr" | "bl" | "both";
  tone?: "steel" | "flat" | "glass";
}

export function Panel({ as: Tag = "div", chamfer = "tr", tone = "steel", className, ...rest }: PanelProps) {
  return <Tag className={cx(styles.panel, className)} data-chamfer={chamfer} data-tone={tone} {...rest} />;
}

/* ----------------------------------------------------------------- Label */

export interface LabelProps extends HTMLAttributes<HTMLElement> {
  as?: ElementType;
  lang?: "en" | "ko";
  marker?: boolean;
}

export function Label({ as: Tag = "p", lang = "en", marker = false, className, ...rest }: LabelProps) {
  return <Tag className={cx(styles.label, className)} data-lang={lang} data-marker={marker} {...rest} />;
}

/* ------------------------------------------------------------------ Stat */

export interface StatProps extends Omit<HTMLAttributes<HTMLDivElement>, "children"> {
  label: ReactNode;
  value: ReactNode;
  unit?: ReactNode;
  note?: ReactNode;
  size?: "hero" | "lg" | "md" | "sm";
  tone?: "ink" | "signal" | "win" | "muted";
  labelLang?: "en" | "ko";
  /** Ref to the numeric node for number-roll choreography. */
  valueRef?: Ref<HTMLSpanElement>;
}

/** Number → unit → label hierarchy. Semantically a description-list group. */
export function Stat({ label, value, unit, note, size = "md", tone = "ink", labelLang = "ko", valueRef, className, ...rest }: StatProps) {
    const t = useTranslations();
  return (
    <div className={cx(styles.stat, className)} data-size={size} data-tone={tone} {...rest}>
      <dt className={styles.label} data-lang={labelLang}>
        {label}
      </dt>
      <dd className={styles.statValue}>
        <span ref={valueRef} data-v2-number="">
          {value}
        </span>
        {unit ? <span className={styles.statUnit}>{unit}</span> : null}
      </dd>
      {note ? <dd className={styles.statNote}>{note}</dd> : null}
    </div>
  );
}

/* ---------------------------------------------------------------- Button */

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "primary" | "ghost" | "quiet";
}

export function Button({ variant = "ghost", className, type = "button", ...rest }: ButtonProps) {
  return <button type={type} className={cx(styles.button, className)} data-variant={variant} {...rest} />;
}

export function buttonClassName(): string {
  return styles.button!;
}

/* ----------------------------------------------------------------- Field */

export interface FieldProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string;
  hideLabel?: boolean;
  inputRef?: Ref<HTMLInputElement>;
}

export function Field({ label, hideLabel = false, id, className, inputRef, ...rest }: FieldProps) {
    const t = useTranslations();
  const inputId = id ?? `v2-field-${label.replace(/\s+/g, "-")}`;
  return (
    <div className={cx(styles.field, className)}>
      <label htmlFor={inputId} className={hideLabel ? "v2-sr-only" : styles.label} data-lang="ko">
        {t(label)}
      </label>
      <input ref={inputRef} id={inputId} className={styles.input} {...rest} />
    </div>
  );
}

/* --------------------------------------------------------------- Divider */

export function Divider({ className, ...rest }: HTMLAttributes<HTMLHRElement>) {
  return <hr className={cx(styles.divider, className)} {...rest} />;
}

/* -------------------------------------------------------------- Wordmark */

/** Product wordmark. Deliberately NOT the official PUBG logo (ART_DIRECTION §9). */
export function Wordmark({ className }: { className?: string }) {
  return (
    <span className={cx(styles.wordmark, className)}>
      {/* B1 Insignia, small-size cut (.ai-bridge/logo/kit). */}
      <svg className={styles.wordmarkMark} viewBox="30 18 196 220" aria-hidden="true" focusable="false">
        <path
          fillRule="evenodd"
          d="M30 18H196L226 48V168L128 238L30 168Z M128 41L153 66L128 91L103 66Z M120 112H150V196H106V126Z"
        />
        {/* the insignia's cut-outs stay dark in every theme (they would show the paper colour in light) */}
        <path className={styles.wordmarkCut} d="M128 41L153 66L128 91L103 66Z M120 112H150V196H106V126Z" />
      </svg>
      <span>
        <span className={styles.wordmarkThin}>PUBG</span> INSIGHT
      </span>
    </span>
  );
}

/* ---------------------------------------------------------------- Status */

export function StatusChip({ tone = "idle", children }: { tone?: "idle" | "live" | "zone" | "warn" | "danger"; children: ReactNode }) {
  return (
    <span className={styles.status} data-tone={tone} role="status">
      <span className={styles.statusDot} aria-hidden="true" />
      {children}
    </span>
  );
}
