"use client";
import { useQuery } from "@tanstack/react-query";

import { fetchMaintenance, maintenanceQueryKey } from "@/api/maintenance";
import { Link } from "@/i18n/navigation";
import { useTranslations } from "@/i18n/useTranslations";
import { V2_ROUTES } from "@/v2/data/paths";
import { PubgUsagePanel } from "@/v2/scenes/admin/PubgUsagePanel";
import { TrafficPanel } from "@/v2/scenes/admin/TrafficPanel";
import styles from "@/v2/scenes/notices/notices.module.css";

/** /admin: site operations at a glance. Rendered only behind AdminShell's administrator gate. */
export function AdminOverview() {
  const t = useTranslations();
  const state = useQuery({ queryKey: maintenanceQueryKey, queryFn: fetchMaintenance, refetchInterval: 30_000, retry: false });
  return (
    <section className={styles.page} aria-labelledby="v2-admin-overview-title">
      <header className={styles.head}>
        <h1 id="v2-admin-overview-title" className={styles.title}>
          {t("운영 현황")}
        </h1>
        {state.data ? (
          <p className={styles.sub}>
            <Link href={V2_ROUTES.adminMaintenance}>{state.data.enabled ? t("점검 중") : t("정상 운영 중")}</Link>
          </p>
        ) : null}
      </header>
      <PubgUsagePanel />
      <TrafficPanel />
    </section>
  );
}
