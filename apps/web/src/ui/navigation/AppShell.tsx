import { useTranslations } from "@/i18n/useTranslations";
import Link from "next/link";
import type { ReactNode } from "react";
import styles from "@/ui/navigation/navigation.module.css";

export type PlayerSection = "overview" | "matches" | "weapons" | "statistics";

export interface AppShellProps {
  children: ReactNode;
  search?: ReactNode;
  utility?: ReactNode;
  playerHref?: string;
  playerName?: string;
  activeSection?: PlayerSection;
  statisticsHref?: string;
  statisticsLabel?: string;
}

const PLAYER_NAV: ReadonlyArray<{
  section: PlayerSection;
  label: string;
  suffix: string;
}> = [
  { section: "overview", label: "개요", suffix: "#overview" },
  { section: "matches", label: "최근 경기", suffix: "#matches" },
  { section: "weapons", label: "무기 인사이트", suffix: "#weapons" },
  { section: "statistics", label: "상세 통계", suffix: "/statistics" },
];

export function AppShell({
  children,
  search,
  utility,
  playerHref,
  playerName,
  activeSection,
  statisticsHref,
  statisticsLabel,
}: AppShellProps) {
    const t = useTranslations();
  return (
    <div className={styles.shell} data-p18-role="shared-shell">
      <header className={styles.topbar}>
        <Link href="/" className={styles.brand} aria-label="PUBG Insight">
          <span className={styles.brandName}>
            <span className={styles.brandThin}>PUBG</span> Insight
          </span>
        </Link>
        {search ? <div className={styles.search}>{search}</div> : null}
        <div className={styles.utility}>{utility}</div>
      </header>

      {playerHref ? (
        <div className={styles.playerBar}>
          {playerName ? (
            <div className={styles.playerContext} aria-hidden="true">
              <span className={styles.playerName}>{playerName}</span>
            </div>
          ) : null}
          <nav className={styles.playerNav} aria-label={t('플레이어 분석 메뉴')}>
            {PLAYER_NAV.map((item) => {
              const href =
                item.section === "statistics" && statisticsHref
                  ? statisticsHref
                  : playerHref + item.suffix;
              const label =
                item.section === "statistics" && statisticsLabel
                  ? statisticsLabel
                  : item.label;
              const active = activeSection === item.section;
              return (
                <Link
                  key={item.section}
                  href={href}
                  aria-current={active ? "page" : undefined}
                  className={[styles.navLink, active ? styles.navLinkActive : ""].filter(Boolean).join(" ")}
                >
                  {label}
                </Link>
              );
            })}
          </nav>
        </div>
      ) : null}

      <div className={styles.content}>{children}</div>
    </div>
  );
}

AppShell.displayName = "AppShell";
