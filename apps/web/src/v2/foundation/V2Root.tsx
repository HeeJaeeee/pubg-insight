import type { ReactNode } from "react";

import "@/v2/foundation/pretendard.css";
import "@/v2/foundation/tokens.css";
import { barlowCondensed, nanumSquareNeo } from "@/v2/foundation/fonts";

/** Marks JS availability before first paint so entrance targets never flash. */
const V2_JS_FLAG = `document.documentElement.dataset.v2Js="1";`;

/** Scopes the v2 Armory foundation (tokens, fonts, grain) to its subtree. */
export function V2Root({ children }: { children: ReactNode }) {
  return (
    <div className={`v2-root ${nanumSquareNeo.variable} ${barlowCondensed.variable}`} data-v2-root="">
      {/* Latin + common Hangul subset of the body face: without this it swaps in after first paint */}
      <link rel="preload" as="font" type="font/woff2" crossOrigin="anonymous" href="/fonts/pretendard/PretendardVariable.subset.91.woff2" />
      <script dangerouslySetInnerHTML={{ __html: V2_JS_FLAG }} />
      {children}
    </div>
  );
}
