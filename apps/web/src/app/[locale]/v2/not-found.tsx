import { useTranslations } from "@/i18n/useTranslations";
import { Link } from "@/i18n/navigation";

import { SystemScreen, systemStyles } from "@/v2/scenes/system/SystemScreen";
import { AccountLinks } from "@/v2/shell/AccountLinks";
import { SiteFooter, SiteHeader } from "@/v2/shell/SiteHeader";
import { V2Search } from "@/v2/shell/V2Search";

export default function V2NotFound() {
    const t = useTranslations();
  return (
    <>
      <SiteHeader homeHref="/v2" center={<V2Search />} utility={<AccountLinks />} />
      <main id="main-content">
        <SystemScreen
          code="404"
          title={t('페이지를 찾을 수 없습니다')}
          body={t('주소가 바뀌었거나 없는 페이지입니다. 플레이어를 찾고 있다면 위 검색창에서 플랫폼과 닉네임으로 바로 검색하세요.')}
          actions={
            <>
              <Link href="/v2" className={systemStyles.primary}>
                {t("홈으로")}</Link>
              <Link href="/v2/leaderboards" className={systemStyles.secondary}>
                {t("리더보드 보기")}</Link>
            </>
          }
        />
      </main>
      <SiteFooter />
    </>
  );
}
