import localFont from "next/font/local";

/**
 * NanumSquare Neo, original NAVER static WOFF2 faces (ADR 0007).
 * See ../fonts/nanum-square-neo/LICENSE.txt. Static faces preserve the familiar
 * Regular=400 / Bold=700 mapping; 500/600 use standard nearest-face matching.
 * Restrict to Korean so the existing Latin faces keep their original appearance.
 */
export const nanumSquareNeo = localFont({
  src: [
    { path: "../fonts/nanum-square-neo/NanumSquareNeoTTF-aLt.woff2", weight: "300", style: "normal" },
    { path: "../fonts/nanum-square-neo/NanumSquareNeoTTF-bRg.woff2", weight: "400", style: "normal" },
    { path: "../fonts/nanum-square-neo/NanumSquareNeoTTF-cBd.woff2", weight: "700", style: "normal" },
    { path: "../fonts/nanum-square-neo/NanumSquareNeoTTF-dEb.woff2", weight: "800", style: "normal" },
    { path: "../fonts/nanum-square-neo/NanumSquareNeoTTF-eHv.woff2", weight: "900", style: "normal" },
  ],
  variable: "--v2-font-nanum",
  display: "swap",
  preload: false,
  adjustFontFallback: false,
  fallback: [],
  declarations: [{ prop: "unicode-range", value: "U+1100-1112,U+1161-1175,U+11A8-11C2,U+3131-3163,U+AC00-D7A3" }],
});

/** Original Latin display face; Korean continues through the shared UI stack. */
export const barlowCondensed = localFont({
  src: [
    { path: "../fonts/BarlowCondensed-500.woff2", weight: "500", style: "normal" },
    { path: "../fonts/BarlowCondensed-600.woff2", weight: "600", style: "normal" },
    { path: "../fonts/BarlowCondensed-700.woff2", weight: "700", style: "normal" },
  ],
  variable: "--v2-font-barlow",
  display: "swap",
  adjustFontFallback: false,
  fallback: [],
});
