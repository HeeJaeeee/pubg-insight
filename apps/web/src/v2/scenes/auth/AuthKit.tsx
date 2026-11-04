"use client";

import { useTranslations } from "@/i18n/useTranslations";



import { Link } from "@/i18n/navigation";
import { useId, type InputHTMLAttributes, type ReactNode } from "react";

import { OAUTH_LABEL, ProviderLogo, type OAuthProvider } from "@/ui/auth/ProviderLogo";
import { resolveMap } from "@/v2/assets/registry";
import { Label, Wordmark } from "@/v2/foundation/primitives";
import styles from "@/v2/scenes/auth/auth.module.css";

/* ------------------------------------------------------------------ frame */

export interface AuthFrameProps {
  eyebrow: string;
  title: string;
  lead?: ReactNode;
  children: ReactNode;
  /** Secondary links under the panel ("이미 계정이 있나요? 로그인"). */
  footer?: ReactNode;
  /** Official in-game scene behind the panel (map theme art, never the minimap). */
  mapKey?: string;
}

/** Centered auth panel over official map art; single column at every width ≤ 960px. */
export function AuthFrame({ eyebrow, title, lead, children, footer, mapKey = "Baltic_Main" }: AuthFrameProps) {
    const t = useTranslations();
  const map = resolveMap(mapKey);
  const art = map.theme ?? map.selection;
  return (
    <div className={styles.frame} data-v2-dark="">
      {art ? <img className={styles.art} src={art.src} alt="" aria-hidden="true" decoding="async" /> : null}
      <section className={styles.panel} aria-labelledby="v2-auth-title">
        <div className={styles.brand} aria-hidden="true">
          <Wordmark />
        </div>
        <h1 id="v2-auth-title" className={styles.title}>
          {title}
        </h1>
        {lead ? <div className={styles.lead}>{lead}</div> : null}
        {children}
      </section>
      {footer ? <div className={styles.footer}>{footer}</div> : null}
    </div>
  );
}

/* ------------------------------------------------------------------ field */

export interface AuthFieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "id"> {
  label: string;
  hint?: string;
  error?: string | null;
}

export function AuthField({ label, hint, error, ...input }: AuthFieldProps) {
    const t = useTranslations();
  const id = useId();
  const described = [hint ? `${id}-hint` : null, error ? `${id}-error` : null].filter(Boolean).join(" ") || undefined;
  return (
    <div className={styles.field}>
      <label htmlFor={id} className={styles.fieldLabel}>
        {t(label)}
      </label>
      <input id={id} className={styles.input} aria-invalid={error ? true : undefined} aria-describedby={described} {...input} />
      {hint ? (
        <p id={`${id}-hint`} className={styles.hint}>
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={`${id}-error`} className={styles.fieldError}>
          {t(error)}
        </p>
      ) : null}
    </div>
  );
}

/* --------------------------------------------------------------- checkbox */

export function AuthCheckbox({
  checked,
  onChange,
  children,
  invalid = false,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  children: ReactNode;
  invalid?: boolean;
}) {
  return (
    <label className={styles.check} data-invalid={invalid || undefined}>
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} aria-invalid={invalid || undefined} />
      <span className={styles.checkBox} aria-hidden="true" />
      <span className={styles.checkText}>{children}</span>
    </label>
  );
}

/* ----------------------------------------------------------------- notice */

export function AuthNotice({ tone = "info", children }: { tone?: "info" | "error" | "success"; children: ReactNode }) {
  return (
    <div className={styles.notice} data-tone={tone} role={tone === "error" ? "alert" : "status"}>
      {children}
    </div>
  );
}

/* -------------------------------------------------------------- providers */

export function ProviderButtons({
  providers,
  onSelect,
  disabled,
}: {
  providers: readonly OAuthProvider[];
  onSelect: (provider: OAuthProvider) => void;
  disabled?: boolean;
}) {
  const t = useTranslations();
  return (
    <div className={styles.providers}>
      {providers.map((p) => (
        <button key={p} type="button" className={styles.provider} data-provider={p} onClick={() => onSelect(p)} disabled={disabled}>
          <ProviderLogo provider={p} size={20} />
          <span>{t(OAUTH_LABEL[p])}</span>
        </button>
      ))}
    </div>
  );
}

/**
 * Kakao is a first-class sign-in method next to Google and Discord (docs/ENVIRONMENT.md), so
 * v2 always offers all three, like Google/Discord whose availability is also decided on the
 * server. It used to depend on the build-time NEXT_PUBLIC_KAKAO_ENABLED flag, whose Dockerfile
 * and .env defaults are "false", which silently dropped "카카오톡으로 계속하기".
 */
export const SOCIAL_PROVIDERS: readonly OAuthProvider[] = ["google", "discord", "kakao"];

export function enabledProviders(): OAuthProvider[] {
  return [...SOCIAL_PROVIDERS];
}

export function Divider({ children }: { children: ReactNode }) {
  return (
    <p className={styles.divider} role="separator">
      <span>{children}</span>
    </p>
  );
}

export function SubmitButton({ children, busy, disabled }: { children: ReactNode; busy?: boolean; disabled?: boolean }) {
    const t = useTranslations();
  return (
    <button type="submit" className={styles.submit} disabled={disabled || busy} aria-busy={busy || undefined}>
      {busy ? t("처리 중…") : children}
    </button>
  );
}

export function TextLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className={styles.textLink}>
      {children}
    </Link>
  );
}

/** Maps Better Auth / challenge error codes to Korean copy (never shows raw server English). */
export function authErrorCopy(error: { code?: string; status?: number; message?: string } | null | undefined, fallback: string): string {
  switch (error?.code) {
    case "TURNSTILE_REQUIRED":
    case "TURNSTILE_INVALID":
      return "보안 확인을 완료한 뒤 다시 시도하세요.";
    case "AUTH_BACKOFF":
      return "시도가 너무 많습니다. 잠시 후 다시 시도하세요.";
    case "INVALID_EMAIL_OR_PASSWORD":
      return "이메일 또는 비밀번호가 올바르지 않습니다.";
    case "EMAIL_NOT_VERIFIED":
      return "이메일 인증을 마쳐야 로그인할 수 있습니다.";
    case "USER_ALREADY_EXISTS":
    case "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL":
      return "이미 가입된 이메일입니다. 로그인하거나 비밀번호를 재설정하세요.";
    case "PASSWORD_TOO_SHORT":
      return "비밀번호는 15자 이상이어야 합니다.";
    case "PASSWORD_TOO_LONG":
      return "비밀번호는 128자 이하여야 합니다.";
    case "PASSWORD_COMPROMISED":
      return "유출된 적이 있는 비밀번호입니다. 다른 비밀번호를 사용하세요.";
    case "INVALID_EMAIL":
      return "이메일 형식이 올바르지 않습니다.";
    case "TERMS_CONSENT_REQUIRED":
    case "AGE_CONFIRMATION_REQUIRED":
      return "필수 항목에 동의해야 가입할 수 있습니다.";
    case "TERMS_VERSION_MISMATCH":
      return "약관이 새로 바뀌었습니다. 페이지를 새로고침한 뒤 다시 동의하세요.";
    case "INVALID_TOKEN":
      return "링크가 만료되었거나 올바르지 않습니다.";
    case "BANNED_USER":
      return "이용이 정지된 계정입니다. 로그인 화면에서 정지 사유와 기한을 확인할 수 있습니다.";
    default:
      if (error?.status === 429) return "요청이 너무 많습니다. 잠시 후 다시 시도하세요.";
      return fallback;
  }
}
