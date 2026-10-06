"use client";
import { useTranslations } from "@/i18n/useTranslations";
import { Link } from "@/i18n/navigation";

import { SystemScreen, systemStyles } from "@/v2/scenes/system/SystemScreen";
import { SiteFooter, SiteHeader } from "@/v2/shell/SiteHeader";

export default function V2Error({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
    const t = useTranslations();
  return (
    <>
      <SiteHeader homeHref="/v2" />
      <main id="main-content">
        <SystemScreen
          code="Error"
          title={t('화면을 표시하지 못했습니다')}
          body={t("일시적인 문제일 수 있습니다. 다시 시도해도 계속되면 잠시 후 이용해 주세요.{v0}", { v0: error.digest ? ` (오류 코드 ${error.digest})` : "" })}
          actions={
            <>
              <button type="button" className={systemStyles.primary} onClick={() => retry()}>
                {t("다시 시도")}</button>
              <Link href="/v2" className={systemStyles.secondary}>
                {t("홈으로")}</Link>
            </>
          }
        />
      </main>
      <SiteFooter />
    </>
  );
}
