"use client";
import { useTranslations } from "@/i18n/useTranslations";
import { LAB_NAV, labCompareHref, labPlayerHref, syntheticLeaderboard } from "@/v2/lab/labRoutes";
import { HomeScene } from "@/v2/scenes/home/HomeScene";
import { SiteFooter, SiteHeader } from "@/v2/shell/SiteHeader";

export default function LabHomePage() {
    const t = useTranslations();
  return (
    <>
      <SiteHeader
        homeHref="/lab/home"
        nav={LAB_NAV}
        utility={
          <>
            <a href="/lab/home">{t('로그인')}</a>
            <a href="/lab/home">{t('회원가입')}</a>
          </>
        }
      />
      <main id="main-content">
        <HomeScene
          searchHref={labPlayerHref}
          shortcuts={[
            { kind: "favorite", label: "chocoTaco", href: "/lab/player?fixture=chocoTaco" },
            { kind: "recent", label: "Yy37768_Gunerge", href: "/lab/player?fixture=gunerge" },
          ]}
          leaderboard={{
            data: syntheticLeaderboard("pc-as", "squad-fpp"),
            shard: "pc-as",
            href: "/lab/leaderboard",
            playerHref: labPlayerHref,
          }}
          compareHref={labCompareHref}
        />
      </main>
      <SiteFooter />
    </>
  );
}
