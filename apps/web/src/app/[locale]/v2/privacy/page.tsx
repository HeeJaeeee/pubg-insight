import type { Metadata } from "next";

import { V2_ROUTES } from "@/v2/data/paths";
import { readLegalOperator } from "@/v2/legal/operator";
import { privacyPolicy } from "@/v2/legal/privacy";
import { LegalDocument } from "@/v2/scenes/legal/LegalDocument";
import { AccountLinks } from "@/v2/shell/AccountLinks";
import { SiteFooter, SiteHeader } from "@/v2/shell/SiteHeader";

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  return { title: `${locale === "en" ? "Privacy Policy" : "개인정보 처리방침"} | PUBG Insight` };
}

export default async function V2PrivacyPage({ params }: Props) {
  const { locale } = await params;
  const operator = readLegalOperator();
  return (
    <>
      <SiteHeader homeHref="/v2" utility={<AccountLinks />} />
      <main id="main-content">
        <LegalDocument doc={privacyPolicy(operator, locale)} sibling={{ label: locale === "en" ? "Terms of Service" : "이용약관", href: V2_ROUTES.terms }} configured={operator.configured} />
      </main>
      <SiteFooter />
    </>
  );
}
