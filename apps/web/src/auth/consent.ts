import { APIError } from "better-auth/api";

import { TERMS_VERSION } from "@/legal/versions";

/**
 * Terms-consent record on the Better Auth user (auth schema, managed by Better Auth's own
 * migration planner). `termsVersion` + `ageConfirmed` come from the client; the acceptance
 * time is always stamped on the server.
 */
export const CONSENT_USER_FIELDS = {
  termsVersion: { type: "string", required: false, input: true },
  ageConfirmed: { type: "boolean", required: false, input: true },
  termsAcceptedAt: { type: "date", required: false, input: false },
} as const;

export type ConsentInput = { termsVersion?: unknown; ageConfirmed?: unknown };

export const CONSENT_ERROR = {
  required: "TERMS_CONSENT_REQUIRED",
  outdated: "TERMS_VERSION_MISMATCH",
  age: "AGE_CONFIRMATION_REQUIRED",
} as const;

/** Validates a submitted consent. Returns the server-stamped fields, or throws a 400. */
export function acceptConsent(input: ConsentInput, now: Date = new Date()): { termsVersion: string; ageConfirmed: true; termsAcceptedAt: Date } {
  if (input.termsVersion == null) throw new APIError("BAD_REQUEST", { message: CONSENT_ERROR.required, code: CONSENT_ERROR.required });
  if (input.termsVersion !== TERMS_VERSION) throw new APIError("BAD_REQUEST", { message: CONSENT_ERROR.outdated, code: CONSENT_ERROR.outdated });
  if (input.ageConfirmed !== true) throw new APIError("BAD_REQUEST", { message: CONSENT_ERROR.age, code: CONSENT_ERROR.age });
  return { termsVersion: TERMS_VERSION, ageConfirmed: true, termsAcceptedAt: now };
}

/** True when the user has accepted the current terms (the consent gate's check). */
export function hasCurrentConsent(user: { termsVersion?: unknown; ageConfirmed?: unknown } | null | undefined): boolean {
  return Boolean(user && user.termsVersion === TERMS_VERSION && user.ageConfirmed === true);
}

const EMAIL_SIGN_UP_PATH = "/sign-up/email";

/**
 * databaseHooks.user.create.before — email sign-up must carry a valid consent; social
 * sign-ups (OAuth callback) are created without one and pass through the consent gate.
 * Any client attempt to set termsAcceptedAt directly is ignored.
 */
export async function beforeUserCreate(
  user: Record<string, unknown>,
  context: { path?: string } | null,
): Promise<{ data: Record<string, unknown> } | void> {
  const { termsAcceptedAt: _ignored, ...rest } = user;
  if (context?.path === EMAIL_SIGN_UP_PATH || rest.termsVersion != null) {
    return { data: { ...rest, ...acceptConsent(rest) } };
  }
  return { data: { ...rest, termsVersion: null, ageConfirmed: null, termsAcceptedAt: null } };
}

/** databaseHooks.user.update.before — a consent update is validated and re-stamped. */
export async function beforeUserUpdate(user: Record<string, unknown>): Promise<{ data: Record<string, unknown> } | void> {
  const { termsAcceptedAt: _ignored, ...rest } = user;
  if ("termsVersion" in rest || "ageConfirmed" in rest) {
    return { data: { ...rest, ...acceptConsent(rest) } };
  }
  return { data: rest };
}
