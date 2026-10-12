import type { NextRequest } from 'next/server';
import createMiddleware from 'next-intl/middleware';
import { routing } from './i18n/routing';
import { seoHeaders } from './seo';

const handleLocale = createMiddleware(routing);

export default function proxy(request: NextRequest) {
  const response = handleLocale(request);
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
  // Skip all paths that should not be internationalized
  matcher: ['/((?!api|health|_next|_vercel|.*\\..*).*)']
};
