/**
 * Legal document versions — shared by the auth server (consent validation) and the UI.
 *
 * Changing TERMS_VERSION makes every signed-in member re-accept on their next visit
 * (the consent gate compares `user.termsVersion` against it). Bump it only for a real
 * terms change and publish the notice first (terms §3: 7 days, 30 days if unfavourable).
 */
export const TERMS_VERSION = "2026-10-01";
export const TERMS_EFFECTIVE_DATE = "2026년 10월 1일";

export const PRIVACY_VERSION = "2026-10-01";
export const PRIVACY_EFFECTIVE_DATE = "2026년 10월 1일";

/** Minimum age for membership (개인정보 보호법 제22조의2: under 14 needs a legal guardian). */
export const MEMBERSHIP_MIN_AGE = 14;
