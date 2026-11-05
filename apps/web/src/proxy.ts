import { NextRequest } from 'next/server';
import createMiddleware from 'next-intl/middleware';
import { routing } from './i18n/routing';
import { canonicalSearchParams, seoHeaders } from './seo';

const handleLocale = createMiddleware(routing);

export default function proxy(request: NextRequest) {
  const requestHeaders = new Headers(request.headers);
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
