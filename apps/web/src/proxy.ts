import { NextRequest } from 'next/server';
import createMiddleware from 'next-intl/middleware';
import { routing } from './i18n/routing';
import { canonicalSearchParams, seoHeaders } from './seo';
import { isMaintenanceAdmin } from './maintenance/admin';
import { maintenanceLoginKey, matchesLoginKey } from './maintenance/loginKey';
import { readMaintenance } from './maintenance/flag';
import { localeFor, renderMaintenanceHtml, retryAfterSeconds } from './maintenance/render';

const handleLocale = createMiddleware(routing);

// While the site is in maintenance the sign-in page opens only with the administrators' key (`?mk=`, ADR 0011).
const LOGIN_PATH = /^\/(?:(?:en|ko)\/)?login\/?$/;

export default async function proxy(request: NextRequest) {
  const requestHeaders = new Headers(request.headers);
  requestHeaders.delete('x-pi-maintenance'); // set below for administrators only; never trusted from the client
  const maintenance = await readMaintenance();
  const loginKeyOk = LOGIN_PATH.test(request.nextUrl.pathname) && Boolean(process.env.BETTER_AUTH_SECRET)
    && matchesLoginKey(request.nextUrl.searchParams.get('mk'), maintenanceLoginKey(process.env.BETTER_AUTH_SECRET as string));
  if (maintenance && !loginKeyOk) {
    const forward: Record<string, string> = {};
    for (const name of ['x-real-ip', 'x-forwarded-for', 'user-agent']) {
      const value = request.headers.get(name);
      if (value) forward[name] = value;
    }
    if (!(await isMaintenanceAdmin(request.headers.get('cookie'), fetch, Date.now(), forward))) {
      const locale = localeFor(request.nextUrl.pathname, request.headers.get('accept-language'));
      return new Response(renderMaintenanceHtml(locale, maintenance), {
        status: 503,
        headers: {
          'Content-Type': 'text/html; charset=utf-8',
          'Cache-Control': 'no-store',
          'Retry-After': String(retryAfterSeconds(maintenance.until)),
          'X-Robots-Tag': 'noindex, nofollow',
        },
      });
    }
    requestHeaders.set('x-pi-maintenance', 'on');
  }
  // Never trust client-provided metadata context; exclude auth tokens and unrelated query values.
  requestHeaders.set('x-pi-pathname', request.nextUrl.pathname);
  requestHeaders.set('x-pi-search', canonicalSearchParams(request.nextUrl.pathname, request.nextUrl.searchParams).toString());
  const response = handleLocale(new NextRequest(request, { headers: requestHeaders }));
  const rewrite = response.headers.get('x-middleware-rewrite');
  if (rewrite) {
    const destination = new URL(rewrite, request.url);
    // Keep our same-origin locale rewrite internal when standalone binds to 0.0.0.0.
    // Next 16 can otherwise treat the proxy worker's localhost origin as external.
    if (destination.origin === new URL(request.url).origin) {
      destination.hostname = process.env.HOSTNAME || '0.0.0.0';
      response.headers.set('x-middleware-rewrite', destination.toString());
    }
  }
  if (response.status < 300) {
    const seo = seoHeaders(request.nextUrl.pathname, request.nextUrl.searchParams);
    if (seo.link) response.headers.append('Link', seo.link);
    if (seo.robots) response.headers.set('X-Robots-Tag', seo.robots);
  }
  return response;
}

export const config = {
  // Exclude actual assets/machine routes, not every dotted page or nickname.
  matcher: ['/((?!(?:api|health|_next|_vercel|assets|fonts|demo|og|_fallback)(?:/|$)|(?:robots\\.txt|sitemap\\.xml|favicon\\.ico|icon\\.svg|apple-icon\\.png|icon-192\\.png|icon-512\\.png|maskable-512\\.png|manifest\\.webmanifest)$).*)']
};
