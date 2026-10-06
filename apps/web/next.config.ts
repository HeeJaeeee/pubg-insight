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
   * v2 Armory is the product surface. Legacy public routes forward to their v2 equivalents with
   * temporary (307) redirects, so the switch is reversible without touching the legacy code.
   * /account (legacy account + admin tools) forwards to the v2 account page, whose menu links the
   * v2 admin pages (/v2/admin/users, /v2/admin/notices).
   */
  async redirects() {
    return [
      { source: "/", destination: "/v2", permanent: false },
      { source: "/login", destination: "/v2/login", permanent: false },
      { source: "/signup", destination: "/v2/signup", permanent: false },
      { source: "/reset-password", destination: "/v2/reset-password", permanent: false },
      { source: "/account", destination: "/v2/account", permanent: false },
      { source: "/players/:platform/:playerName/statistics", destination: "/v2/players/:platform/:playerName?view=detail", permanent: false },
      { source: "/players/:platform/:playerName/matches/:matchId", destination: "/v2/players/:platform/:playerName/matches/:matchId", permanent: false },
      { source: "/players/:platform/:playerName", destination: "/v2/players/:platform/:playerName", permanent: false },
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
