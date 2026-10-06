import { getRequestConfig } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { routing } from './i18n/routing';

export const locales = routing.locales;
export const defaultLocale = routing.defaultLocale;

export default getRequestConfig(async ({ requestLocale }) => {
  const locale = await requestLocale;
  if (!locale || !locales.some((supported) => supported === locale)) notFound();

  return {
    locale,
    timeZone: "Asia/Seoul",
    messages: (await import(`./messages/${locale}.json`)).default,
    onError(error) {
      console.error('next-intl error:', error.message);
    }
  };
});
