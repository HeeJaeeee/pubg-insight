/**
 * Service operator identity for the legal pages (개인정보 처리방침 / 이용약관).
 *
 * The operator's published name/e-mail are PUBLISHED_OPERATOR below; build-time env may override:
 *   NEXT_PUBLIC_LEGAL_OPERATOR_NAME     운영자(대표자) 성명 또는 상호
 *   NEXT_PUBLIC_LEGAL_CONTACT_EMAIL     개인정보 문의·권리 행사 이메일
 *   NEXT_PUBLIC_LEGAL_PRIVACY_OFFICER   개인정보 보호책임자 성명 (기본: 운영자)  (optional)
 *   NEXT_PUBLIC_LEGAL_CONTACT_PHONE     전화번호                               (optional)
 *
 * 개인정보 보호법 제30조 제1항 제6호 requires the officer's name (or department) and a contact.
 * A small operator that designates no officer is the officer itself (제31조 제2항), which is
 * why the officer defaults to the operator. Missing required values render as a visible
 * "설정 필요" marker so an unconfigured build is obvious before publishing.
 */
export interface LegalOperator {
  name: string;
  officer: string;
  email: string;
  phone: string | null;
  /** false = at least one required value is missing (never publish in this state). */
  configured: boolean;
}

export const LEGAL_PLACEHOLDER = "설정 필요";

/** The operator's published identity (provided by the operator for the legal pages). */
export const PUBLISHED_OPERATOR = {
  name: "김재희",
  email: "gogoomandoo1@gmail.com",
} as const;

export function readLegalOperator(
  env: Record<string, string | undefined> = {
    NEXT_PUBLIC_LEGAL_OPERATOR_NAME: process.env.NEXT_PUBLIC_LEGAL_OPERATOR_NAME || PUBLISHED_OPERATOR.name,
    NEXT_PUBLIC_LEGAL_CONTACT_EMAIL: process.env.NEXT_PUBLIC_LEGAL_CONTACT_EMAIL || PUBLISHED_OPERATOR.email,
    NEXT_PUBLIC_LEGAL_PRIVACY_OFFICER: process.env.NEXT_PUBLIC_LEGAL_PRIVACY_OFFICER,
    NEXT_PUBLIC_LEGAL_CONTACT_PHONE: process.env.NEXT_PUBLIC_LEGAL_CONTACT_PHONE,
  },
): LegalOperator {
  const clean = (v: string | undefined) => v?.trim() || null;
  const name = clean(env.NEXT_PUBLIC_LEGAL_OPERATOR_NAME);
  const email = clean(env.NEXT_PUBLIC_LEGAL_CONTACT_EMAIL);
  const validEmail = email && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : null;
  return {
    name: name ?? LEGAL_PLACEHOLDER,
    officer: clean(env.NEXT_PUBLIC_LEGAL_PRIVACY_OFFICER) ?? name ?? LEGAL_PLACEHOLDER,
    email: validEmail ?? LEGAL_PLACEHOLDER,
    phone: clean(env.NEXT_PUBLIC_LEGAL_CONTACT_PHONE),
    configured: Boolean(name && validEmail),
  };
}
