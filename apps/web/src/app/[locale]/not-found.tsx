import { useTranslations } from "@/i18n/useTranslations";
import { V2Root } from "@/v2/foundation/V2Root";
import { SystemScreen } from "@/v2/scenes/system/SystemScreen";
import { SiteFooter, SiteHeader } from "@/v2/shell/SiteHeader";

/** Unmatched URLs anywhere in the app get the v2 404 (the v2 layout is not above this file). */
export default function NotFound() {
    const t = useTranslations();
  return (
    <V2Root>
      <SiteHeader homeHref="/v2" />
      <main id="main-content">
        <SystemScreen code="404" title={t('페이지를 찾을 수 없습니다')} body={t('주소가 바뀌었거나 없는 페이지입니다. 홈에서 플레이어를 검색해 보세요.')} />
      </main>
      <SiteFooter />
    </V2Root>
  );
}
