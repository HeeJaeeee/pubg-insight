import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";

import { describe, expect, it } from "vitest";

/**
 * User-facing copy rule (round 12): the v2 UI speaks to players, not developers. Korean strings
 * must not explain internals — APIs, servers, caches, telemetry, coordinates, data sources.
 * Legal attribution required by the PUBG developer terms (footer) is the only exception.
 */
const ROOTS = ["src/v2/scenes", "src/v2/shell", "src/app/[locale]/(armory)"].map((p) => join(__dirname, "..", "..", p));
const BANNED = /API|텔레메트리|캐시|서버에서|서버가|엔드포인트|업스트림|파서|스키마|좌표 범위|공개되지 않아|공식 API|공식 정보|공식 이미지|단일 큐|갱신합니다|나란히|봅니다/;
/** Round 13: facts are separated by spacing (2-facts), never by " · " text separators. */
const DOT_SEPARATOR = / · /;
/** file (relative to apps/web) → exact strings allowed despite matching BANNED */
const ALLOWED: Record<string, readonly string[]> = {
  "src/v2/shell/SiteHeader.tsx": ["KRAFTON에 있으며 PUBG API를 통해 제공됩니다."],
};

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    return statSync(full).isDirectory() ? walk(full) : /\.tsx?$/.test(name) ? [full] : [];
  });
}

/** Hangul-bearing string literals, template chunks and JSX text (comments stripped). */
function koreanStrings(source: string): string[] {
  const code = source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/.*$/gm, "$1");
  const out: string[] = [];
  for (const m of code.matchAll(/"([^"\n]*)"|'([^'\n]*)'|`([^`]*)`|>([^<>{}]+)</g)) {
    const s = (m[1] ?? m[2] ?? m[3] ?? m[4] ?? "").trim();
    if (/[가-힣]/.test(s)) out.push(s.replace(/\s+/g, " "));
  }
  return out;
}

describe("v2 user-facing copy", () => {
  it("the scanner sees literals, templates and JSX text", () => {
    const found = koreanStrings('const a = "공식 API가 제공합니다"; <p>서버에서 불러옵니다</p>; `캐시 ${x}`; // 주석 API');
    expect(found.filter((s) => BANNED.test(s))).toHaveLength(3);
  });

  it("never explains implementation details to players", () => {
    const offenders: string[] = [];
    for (const root of ROOTS) {
      for (const file of walk(root)) {
        const rel = relative(join(__dirname, "..", ".."), file).replaceAll("\\", "/");
        const allowed = ALLOWED[rel] ?? [];
        const source = readFileSync(file, "utf8");
        for (const s of koreanStrings(source)) {
          if ((BANNED.test(s) || DOT_SEPARATOR.test(s)) && !allowed.some((a) => s.includes(a))) offenders.push(`${rel}: ${s}`);
        }
        // " · " joined in code (join(" · "), {" · "}) and the small-English eyebrow marker
        if (/["'`] · ["'`]/.test(source)) offenders.push(`${rel}: \" · \" separator in code`);
        if (/<Label\s+marker/.test(source)) offenders.push(`${rel}: eyebrow <Label marker>`);
      }
    }
    expect(offenders).toEqual([]);
  });
});
