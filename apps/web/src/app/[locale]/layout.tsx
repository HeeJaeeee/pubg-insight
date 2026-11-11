import type { Metadata, Viewport } from "next";
import { headers } from "next/headers";
import type { ReactNode } from "react";
import { notFound } from "next/navigation";
import { NextIntlProvider } from "@/ui/providers/NextIntlProvider";
import { getMessages, getTranslations } from "next-intl/server";

import "@/ui/global.css";

import { MotionProvider } from "@/motion";
import { UIProvider } from "@/ui/providers";
import { MaintenanceStrip } from "@/maintenance/MaintenanceStrip";
import { resolvePersistedThemeMode } from "@/ui/server-theme";
import { THEME_INIT_SCRIPT } from "@/ui/theme";
import { THEME_INIT_SCRIPT_V2 } from "@/v2/foundation/theme";
import { locales } from "@/i18n";
import { fallbackPageMetadata, SITE_ORIGIN } from "@/seo";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const requestHeaders = await headers();
  const pathname = requestHeaders.get("x-pi-pathname") ?? (locale === "en" ? "/en" : "/");
  const search = new URLSearchParams(requestHeaders.get("x-pi-search") ?? "");
  return {
    metadataBase: new URL(SITE_ORIGIN),
    title: "PUBG Insight",
    applicationName: "PUBG Insight",
    description: locale === "en" ? "PUBG player, match, weapon, and attachment analytics" : "배틀그라운드 플레이어 전적, 경기, 무기와 파츠 분석",
    openGraph: { siteName: "PUBG Insight", type: "website" },
    ...fallbackPageMetadata(pathname, search),
  };
}

// theme-color is rewritten before paint by THEME_INIT_SCRIPT_V2 (light/dark/system); colorScheme stays unset so both are allowed
export const viewport: Viewport = { themeColor: "#0b0e10" };

export default async function RootLayout({
  children,
  params,
}: Readonly<{ children: ReactNode; params: Promise<{ locale: string }> }>) {
  const { locale } = await params;
  if (!locales.some((supported) => supported === locale)) notFound();

  const [messages, t] = await Promise.all([getMessages(), getTranslations()]);

  const requestHeaders = await headers();
  const maintenanceOn = requestHeaders.get("x-pi-maintenance") === "on"; // set by proxy.ts for administrators only
  const initialMode = await resolvePersistedThemeMode(requestHeaders);
  const explicitTheme =
    initialMode === "light" || initialMode === "dark" ? initialMode : undefined;

  return (
    <html lang={locale} data-theme={explicitTheme} suppressHydrationWarning>
      <head>
        <script
          id="pubg-insight-theme-init"
          dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }}
        />
        <script id="pubg-insight-v2-theme-init" dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT_V2 }} />
      </head>
      <body>
        <a href="#main-content" className="skipLink">
          {t("본문으로 건너뛰기")}</a>
        {maintenanceOn ? <MaintenanceStrip locale={locale} /> : null}
        <NextIntlProvider messages={messages} locale={locale}>
          <UIProvider initialMode={initialMode}>
            <MotionProvider>{children}</MotionProvider>
          </UIProvider>
        </NextIntlProvider>
        {requestHeaders.get("host") === "pubginsight.com" ? (
          <script
            defer
            src="https://static.cloudflareinsights.com/beacon.min.js"
            data-cf-beacon={JSON.stringify({ token: "66871079a8c344048284828f783cbb85" })}
          />
        ) : null}
      </body>
    </html>
  );
}
