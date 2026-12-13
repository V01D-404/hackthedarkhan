import { NextResponse, type NextRequest } from 'next/server';
import { API_HOST, LEGACY_HOST, LIVE_HOST, LOGIN_HOST, ORGANIZATION_HOST, ORG_COMPAT_HOST, STATUS_HOST, WORKSPACES, WWW_HOST, portalHostAllowed, portalRoutingEnabled, workspaceHost } from './server/portal-hosts';

const redirect = (host: string, path: string, status = 307) =>
  NextResponse.redirect(new URL(path, 'https://' + host), { status, headers: { 'cache-control': 'no-store' } });

export function proxy(request: NextRequest) {
  const eventMode = process.env.NEXT_PUBLIC_HTD_2027 === '1';
  const entry = /^\/(apply|workspace|builder|mentor|judge|checkin|organizer|admin)(\/|$)/.test(request.nextUrl.pathname)
    && request.nextUrl.pathname !== '/apply/reference';
  if (!portalRoutingEnabled()) {
    if (eventMode && entry && request.method === 'GET') return NextResponse.redirect(new URL('/event', request.url));
    return NextResponse.next();
  }
  const host = request.headers.get('host')?.toLowerCase() ?? '';
  if (!portalHostAllowed(host, [process.env.VERCEL_URL, process.env.VERCEL_BRANCH_URL])) {
    return new NextResponse(null, { status: 421, headers: { 'cache-control': 'no-store' } });
  }

  const { pathname, search } = request.nextUrl;
  const safeMethod = request.method === 'GET' || request.method === 'HEAD';
  if (host === LEGACY_HOST && safeMethod && !/^\/(?:api|_next)(?:\/|$)/.test(pathname)) {
    // Old emails are still valid: preserve their path and token, without
    // exposing the URL through the Referer header or caching the redirect.
    const target = new URL('https://' + WWW_HOST);
    target.pathname = pathname;
    target.search = search;
    return NextResponse.redirect(target, { status: 307, headers: { 'cache-control': 'no-store', 'referrer-policy': 'no-referrer' } });
  }
  if (host === (eventMode ? ORGANIZATION_HOST : ORG_COMPAT_HOST)) {
    if (!safeMethod) return new NextResponse(null, { status: 404, headers: { 'cache-control': 'no-store' } });
    // Set fields separately so a request path cannot replace the destination authority.
    const target = new URL('https://' + (eventMode ? ORG_COMPAT_HOST : ORGANIZATION_HOST));
    target.pathname = pathname;
    target.search = search;
    return NextResponse.redirect(target, 308);
  }
  const publicAuthPage = /^\/(?:login|register|forgot|verify|reset)\/?$/.test(pathname);
  if (safeMethod && (host === WWW_HOST || host === 'hackthedarkhan.xyz') && publicAuthPage) {
    const target = new URL('https://' + LOGIN_HOST);
    target.pathname = pathname;
    target.search = search;
    return NextResponse.redirect(target, { status: 307, headers: { 'cache-control': 'no-store', 'referrer-policy': 'no-referrer' } });
  }
  if (safeMethod && host === LOGIN_HOST && (pathname === '/builder' || pathname === '/workspace')) {
    return redirect(host, '/api/sso/home');
  }
  if (eventMode && safeMethod && entry && (workspaceHost(host) || host === WWW_HOST || host === 'hackthedarkhan.xyz')) return redirect(host, '/event');
  if (host === API_HOST || host === STATUS_HOST) {
    const path = host === API_HOST ? '/v1/health' : '/';
    const incidentHistory = eventMode && host === STATUS_HOST && pathname === '/incidents';
    if (!safeMethod || (pathname !== path && !incidentHistory)) {
      return new NextResponse(null, { status: 404, headers: { 'cache-control': 'no-store' } });
    }
    const target = request.nextUrl.clone();
    target.pathname = incidentHistory ? '/api/v2/status' : '/api/v1/health';
    target.search = '';
    return NextResponse.rewrite(target);
  }

  if (host === LOGIN_HOST && pathname === '/sso/continue' && safeMethod) {
    const target = request.nextUrl.clone();
    target.pathname = '/api/sso/authorize';
    return NextResponse.rewrite(target);
  }

  if (workspaceHost(host)) {
    // Staff and participant portals use existing accounts; only shared identity handles signup.
    if (pathname === '/register' || pathname.startsWith('/register/')) {
      return new NextResponse(null, { status: 404, headers: { 'cache-control': 'no-store' } });
    }
    // Event role hosts serve only their own space. The legacy platform APIs authorize by global account roles,
    // not by the host's space, so they never answer there.
    if (eventMode && /^\/api\/(?:ops\/(?!public(?:\/|$))|actions(?:\/|$)|export\/|admin\/)/.test(pathname)) {
      return new NextResponse(null, { status: 404, headers: { 'cache-control': 'no-store' } });
    }
    if (safeMethod && host === 'admin.hackthedarkhan.xyz' && pathname === '/admin') return redirect(host, WORKSPACES[host]);
    if (safeMethod && pathname === '/login') return redirect(host, '/api/sso/start');
    // Avoid rendering a private workspace frame for a browser without a session.
    // The server validates the cookie, role and MFA independently on every read.
    if (!eventMode && safeMethod && (pathname === WORKSPACES[host] || pathname.startsWith(WORKSPACES[host] + '/'))
      && !request.cookies.has('__Host-htd_workspace')) return redirect(host, '/api/sso/start');

    if (['/api/auth/login', '/api/auth/register', '/api/auth/verify', '/api/auth/google', '/api/auth/google-callback',
      '/api/auth/forgot', '/api/auth/reset', '/api/auth/resend', '/api/auth/password', '/api/auth/delete',
      '/api/auth/mfa-setup', '/api/auth/mfa-enable', '/api/auth/mfa-verify', '/api/auth/mfa-disable'].includes(pathname)) {
      return new NextResponse(null, { status: 404, headers: { 'cache-control': 'no-store' } });
    }
  }
  if (safeMethod && pathname === '/') {
    // `/results` has no index page; the event's live host opens the stage leaderboard.
    if (host === LIVE_HOST) return redirect(host, eventMode ? '/stage/leaderboard' : '/stage');
    if (host === LOGIN_HOST) return redirect(host, '/login');
    if (workspaceHost(host)) return redirect(host, eventMode ? '/event' : WORKSPACES[host]);
  }
  return NextResponse.next();
}

export const config = { matcher: '/:path*' };
