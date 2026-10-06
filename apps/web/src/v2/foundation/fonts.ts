import localFont from "next/font/local";

/**
 * Barlow Condensed (SIL OFL 1.1, see ../fonts/BarlowCondensed-LICENSE.txt).
 * Display numerals, weapon names, and uppercase labels (ART_DIRECTION §4).
 * Pretendard (OFL) is self-hosted as a unicode-range dynamic subset via
 * ./pretendard.css so only the Hangul chunks actually rendered are fetched.
 */
export const barlowCondensed = localFont({
  src: [
    { path: "../fonts/BarlowCondensed-500.woff2", weight: "500", style: "normal" },
    { path: "../fonts/BarlowCondensed-600.woff2", weight: "600", style: "normal" },
    { path: "../fonts/BarlowCondensed-700.woff2", weight: "700", style: "normal" },
  ],
  variable: "--v2-font-barlow",
  display: "swap",
  fallback: ["Arial Narrow", "system-ui", "sans-serif"],
});
