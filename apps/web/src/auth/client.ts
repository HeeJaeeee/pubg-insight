import { createAuthClient } from "better-auth/client";
import { adminClient, inferAdditionalFields, twoFactorClient } from "better-auth/client/plugins";

export const authClient = createAuthClient({
  baseURL: process.env.NEXT_PUBLIC_APP_ORIGIN ?? "",
  plugins: [
    twoFactorClient(),
    adminClient(),
    // terms-consent fields on the user (auth/consent.ts CONSENT_USER_FIELDS)
    inferAdditionalFields({
      user: {
        termsVersion: { type: "string", required: false },
        ageConfirmed: { type: "boolean", required: false },
        termsAcceptedAt: { type: "date", required: false, input: false },
      },
    }),
  ],
});
