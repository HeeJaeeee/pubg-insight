import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

const withNextIntl = createNextIntlPlugin("./src/i18n.ts");


const OFFICIAL_ASSET_REVISION =
  "32b13b51128b8d8909ae5e77f3b833e01230b24d";
const OFFICIAL_RICH_WEAPON_REVISION = "pubg-com-2026-09-24";

const nextConfig: NextConfig = {
  output: "standalone",
  // Preserve the internal bind origin chosen by the locale proxy.
  skipProxyUrlNormalize: true,
  poweredByHeader: false,
  /**
   * The v2 Armory is served at the site root. The old /v2 prefix and the retired legacy
   * statistics page forward with temporary (307) redirects: a cached permanent redirect would
   * loop for returning visitors if the web image is ever rolled back to the /v2 build. Query
   * strings (reset/verify tokens, ?next=) are preserved by Next.
   */
  async redirects() {
    return [
      { source: "/v2", destination: "/", permanent: false },
      { source: "/v2/:path*", destination: "/:path*", permanent: false },
      { source: "/en/v2", destination: "/en", permanent: false },
      { source: "/en/v2/:path*", destination: "/en/:path*", permanent: false },
      { source: "/players/:platform/:playerName/statistics", destination: "/players/:platform/:playerName?view=detail", permanent: false },
      { source: "/en/players/:platform/:playerName/statistics", destination: "/en/players/:platform/:playerName?view=detail", permanent: false },
    ];
  },
  async headers() {
    return [
      {
        source: "/assets/weapons/rich/:path*",
        has: [
          {
            type: "query",
            key: "v",
            value: OFFICIAL_RICH_WEAPON_REVISION,
          },
        ],
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=31536000, immutable",
          },
        ],
      },
      {
        source: "/assets/:path*",
        has: [
          {
            type: "query",
            key: "v",
            value: OFFICIAL_ASSET_REVISION,
          },
        ],
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=31536000, immutable",
          },
        ],
      },
    ];
  },
};

export default withNextIntl(nextConfig);
