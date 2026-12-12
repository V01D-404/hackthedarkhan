import { NextResponse, type NextRequest } from 'next/server';
import { API_HOST, LIVE_HOST, LOGIN_HOST, ORG_COMPAT_HOST, STATUS_HOST, WORKSPACES, portalHostAllowed, portalRoutingEnabled, workspaceHost } from './server/portal-hosts';

const redirect = (host: string, path: string, status = 307) =>
  NextResponse.redirect(new URL(path, 'https://' + host), { status, headers: { 'cache-control': 'no-store' } });

export function proxy(request: NextRequest) {
  const eventMode=process.env.NEXT_PUBLIC_HTD_2027==='1';
  const entry=/^\/(apply|workspace|builder|mentor|judge|checkin|organizer|admin)(\/|$)/.test(request.nextUrl.pathname);
  if (!portalRoutingEnabled()) {
    if(eventMode && entry && request.method==='GET')return NextResponse.redirect(new URL('/event',request.url));
    return NextResponse.next();
  }
  const host = request.headers.get('host')?.toLowerCase() ?? '';
  if (!portalHostAllowed(host, [process.env.VERCEL_URL, process.env.VERCEL_BRANCH_URL])) {
    return new NextResponse(null, { status: 421, headers: { 'cache-control': 'no-store' } });
  }

  const { pathname, search } = request.nextUrl;
  const safeMethod = request.method === 'GET' || request.method === 'HEAD';
  if(eventMode && safeMethod && entry)return redirect(host,'/event');
  if (host === ORG_COMPAT_HOST) {
    if (!safeMethod) return new NextResponse(null, { status: 404, headers: { 'cache-control': 'no-store' } });
    // Set fields separately so a request path cannot replace the destination authority.
    const target = new URL('https://org.hackthedarkhan.xyz');
    target.pathname = pathname;
    target.search = search;
    return NextResponse.redirect(target, 308);
  }
  if (host === API_HOST || host === STATUS_HOST) {
    const path = host === API_HOST ? '/v1/health' : '/';
    const incidentHistory = host === STATUS_HOST && pathname === '/incidents';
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
    if (safeMethod && host === 'admin.hackthedarkhan.xyz' && pathname === '/admin') return redirect(host, WORKSPACES[host]);
    if (safeMethod && pathname === '/login') return redirect(host, '/api/sso/start');
    if (['/api/auth/login', '/api/auth/register', '/api/auth/verify', '/api/auth/google', '/api/auth/google-callback',
      '/api/auth/forgot', '/api/auth/reset', '/api/auth/resend', '/api/auth/password', '/api/auth/delete',
      '/api/auth/mfa-setup', '/api/auth/mfa-enable', '/api/auth/mfa-verify', '/api/auth/mfa-disable'].includes(pathname)) {
      return new NextResponse(null, { status: 404, headers: { 'cache-control': 'no-store' } });
    }
  }
  if (safeMethod && pathname === '/') {
    if (host === LIVE_HOST) return redirect(host, '/stage');
    if (host === LOGIN_HOST) return redirect(host, '/login');
    if (workspaceHost(host)) return redirect(host, eventMode?'/event':WORKSPACES[host]);
  }
  return NextResponse.next();
}

export const config = { matcher: '/:path*' };
