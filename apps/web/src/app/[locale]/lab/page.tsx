import { useTranslations } from "@/i18n/useTranslations";
import Link from "next/link";

import { Label, Panel } from "@/v2/foundation/primitives";
import { SiteHeader } from "@/v2/shell/SiteHeader";

const PAGES = [
  { href: "/lab/home", title: "Home — 로비", note: "조명 받은 무기 스테이지, 검색, 맵 스트립" },
  { href: "/lab/player?fixture=chocoTaco", title: "Player — chocoTaco", note: "Identity · Recent Form · Loadout (랭크 없음, 일반 경기 중심)" },
  { href: "/lab/player?fixture=gunerge", title: "Player — Yy37768_Gunerge", note: "랭크 상위 플레이어 fixture" },
  { href: "/lab/player?fixture=chocoTaco&name=AVeryLongPlayerNickname_2026", title: "Player — 긴 닉네임", note: "긴 이름 수용 확인" },
  { href: "/lab/foundation", title: "Foundation", note: "팔레트, 타이포, 재질, 프리미티브" },
  { href: "/lab/assets", title: "Assets", note: "api-assets 로컬 인벤토리" },
];

export default function LabIndex() {
    const t = useTranslations();
  return (
    <>
      <SiteHeader homeHref="/lab" nav={false} />
      <main id="main-content" style={{ padding: "48px var(--v2-gutter)", display: "grid", gap: 24 }}>
        <Label marker>v2 Armory Lab</Label>
        <h1 style={{ margin: 0, fontSize: 32 }}>{t('디자인 승인용 장면')}</h1>
        <ul style={{ display: "grid", gap: 8, margin: 0, padding: 0, listStyle: "none", maxWidth: 720 }}>
          {PAGES.map((p) => (
            <li key={p.href}>
              <Link href={p.href}>
                <Panel style={{ display: "grid", gap: 6, padding: 20 }}>
                  <strong style={{ fontSize: 17 }}>{p.title}</strong>
                  <span style={{ fontSize: 14, color: "var(--v2-ink-3)" }}>{p.note}</span>
                </Panel>
              </Link>
            </li>
          ))}
        </ul>
      </main>
    </>
  );
}
