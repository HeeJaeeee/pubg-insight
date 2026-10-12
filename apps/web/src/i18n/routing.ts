import { defineRouting } from "next-intl/routing";

export const routing = defineRouting({
  locales: ["ko", "en"],
  defaultLocale: "ko",
  localePrefix: "as-needed",
  localeDetection: false,
  // next-intl's hreflang header uses the proxy's http:// origin; src/seo.ts emits https canonical + hreflang
  alternateLinks: false,
});
