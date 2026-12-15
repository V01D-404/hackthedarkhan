import { NextResponse } from 'next/server';
import { hashToken, newToken } from '@/server/auth/password';
import { currentUser, WORKSPACE_SESSION_COOKIE } from '@/server/auth/session';
import { exchangeHandoff, issueHandoff } from '@/server/auth/workspace-session';
import { clientIp, forbidden, handle, notFound } from '@/server/http';
import { LOGIN_HOST, WORKSPACES, portalRoutingEnabled, workspaceHost } from '@/server/portal-hosts';
import { admits } from '@/server/darkhan-access';
import { portal } from '@/lib/darkhan';
import { rateLimit } from '@/server/rate-limit';
import type { NextRequest } from 'next/server';

export const dynamic = 'force-dynamic';

const VERIFIER = '__Host-htd_workspace_verifier';
const TOKEN = /^[A-Za-z0-9_-]{43}$/;
const CHALLENGE = /^[a-f0-9]{64}$/;
const cookie = { httpOnly: true, secure: true, sameSite: 'lax' as const, path: '/' };
function redirect(target: URL) {
  return NextResponse.redirect(target, { status: 303, headers: { 'cache-control': 'no-store', 'referrer-policy': 'no-referrer' } });
}

export const GET = handle(async (request, context: { params: Promise<{ step: string }> }) => {
  if (!portalRoutingEnabled()) throw notFound();
  const req = request as NextRequest;
  const { step } = await context.params;
  const host = req.headers.get('host')?.toLowerCase() ?? '';
  const { searchParams } = req.nextUrl;

  if (step === 'home' && host === LOGIN_HOST) {
    const origin = 'https://' + LOGIN_HOST;
    const user = await currentUser();
    if (!user?.sessionId) return redirect(new URL('/login', origin));
    // Event portal: the login selector lists only the entitled workspaces and forwards a single one directly.
    if (portal) return redirect(new URL('/event', origin));
    const hosts = Object.keys(WORKSPACES).filter(workspaceHost);
    const preferred = [hosts.find((name) => name.startsWith('admin.')), ...hosts];
    let destination: string | undefined;
    if (user.emailVerified && !user.mfa.staffPending) {
      for (const name of new Set(preferred)) {
        if (name && await admits(user, name)) { destination = name; break; }
      }
    }
    return redirect(destination ? new URL('/api/sso/start', 'https://' + destination) : new URL('/account', origin));
  }

  if (step === 'start' && workspaceHost(host)) {
    // Avoid replacing the verifier with a cross-site subresource or form request.
    const destination = req.headers.get('sec-fetch-dest');
    if (destination && destination !== 'document') throw forbidden();
    const verifier = newToken();
    const target = new URL('https://' + LOGIN_HOST + '/api/sso/authorize');
    target.searchParams.set('workspace', host);
    target.searchParams.set('challenge', hashToken(verifier));
    const response = redirect(target);
    response.cookies.set('__Host-htd_mentor_intent',host==='app.hackthedarkhan.xyz'&&searchParams.get('apply')==='mentor'?'1':'0',{...cookie,maxAge:900});
    response.cookies.set(VERIFIER, verifier, { ...cookie, maxAge: 900 });
    return response;
  }

  if (step === 'authorize' && host === LOGIN_HOST) {
    const workspace = searchParams.get('workspace') ?? '';
    const challenge = searchParams.get('challenge') ?? '';
    if (!workspaceHost(workspace) || !CHALLENGE.test(challenge)) throw forbidden();
    const user = await currentUser();
    if (!user?.sessionId) {
      const login = new URL('https://' + LOGIN_HOST + '/login');
      login.searchParams.set('next', '/sso/continue?' + new URLSearchParams({ workspace, challenge }));
      return redirect(login);
    }
    if (!user.emailVerified || user.mfa.staffPending) throw forbidden();
    if (!await admits(user, workspace)) {
      if (portal && req.headers.get('sec-fetch-mode') === 'navigate' && req.headers.get('sec-fetch-dest') === 'document') {
        return redirect(new URL('/event?notice=workspace-denied', 'https://' + LOGIN_HOST));
      }
      throw forbidden();
    }
    await rateLimit('workspace-handoff:' + user.id, 20, 60);
    const code = await issueHandoff(user.sessionId, workspace, challenge);
    if (!code) throw forbidden();
    const target = new URL('https://' + workspace + '/api/sso/exchange');
    target.searchParams.set('code', code);
    return redirect(target);
  }

  if (step === 'exchange' && workspaceHost(host)) {
    const code = searchParams.get('code') ?? '';
    const verifier = req.cookies.get(VERIFIER)?.value ?? '';
    if (!TOKEN.test(code) || !TOKEN.test(verifier)) throw forbidden();
    await rateLimit('workspace-exchange:' + clientIp(req), 60, 60);
    const session = await exchangeHandoff(host, code, verifier);
    if (!session) throw forbidden();
    const home=host==='app.hackthedarkhan.xyz'&&req.cookies.get('__Host-htd_mentor_intent')?.value==='1'?'/event?apply=mentor':'/event';
    const response = redirect(new URL(portal?home:WORKSPACES[host], 'https://' + host));
    response.cookies.set('__Host-htd_mentor_intent','',{...cookie,maxAge:0});
    response.cookies.set(WORKSPACE_SESSION_COOKIE, session.token, { ...cookie, expires: session.expiresAt });
    response.cookies.set(VERIFIER, '', { ...cookie, maxAge: 0 });
    return response;
  }

  throw notFound();
});
