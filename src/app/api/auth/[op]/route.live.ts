// POST /api/auth/{register|login|logout|verify|resend|forgot|reset|profile|password}
// GET  /api/auth/{google|google-callback}   (Google Sign-In redirect flow)
import { assertAccountCreation } from '@/server/access-policy';
import * as accounts from '@/server/accounts';
import { NextResponse } from 'next/server';
import { GoogleError, googleEnabled, googleFinish, googleStart } from '@/server/auth/google';
import { currentUser, destroySession, requireUser } from '@/server/auth/session';
import { env } from '@/server/env';
import { l } from '@/lib/i18n/core';
import { clientIp, handle, json, notFound, readJson } from '@/server/http';
import { rateLimit } from '@/server/rate-limit';

export const dynamic = 'force-dynamic';

export const POST = handle(async (req, ctx: { params: Promise<{ op: string }> }) => {
  const { op } = await ctx.params;
  const ip = clientIp(req);
  const ua = req.headers.get('user-agent');
  switch (op) {
    case 'register': {
      assertAccountCreation();
      const input = await readJson(req, accounts.registerSchema);
      await rateLimit(`register:${ip}`, 10, 3600);
      return json(await accounts.register(input));
    }
    case 'login': {
      const input = await readJson(req, accounts.loginSchema);
      await rateLimit(`login:${ip}`, 30, 600);
      await rateLimit(`login:${input.email}`, 12, 600);
      return json(await accounts.login(input, ua));
    }
    case 'logout': {
      await destroySession();
      return json({ ok: true, message: l('Гарлаа.', 'Signed out.') });
    }
    case 'verify': {
      await rateLimit(`verify:${ip}`, 30, 600);
      return json(await accounts.verifyEmail((await readJson(req, accounts.tokenSchema)).token, ua));
    }
    case 'resend': {
      const input = await readJson(req, accounts.resendSchema);
      await rateLimit(`resend:${ip}`, 12, 3600);
      const user = await currentUser();
      return json(await accounts.resendVerification(input, user && { id: user.id, email: user.email }));
    }
    case 'forgot': {
      await rateLimit(`forgot:${ip}`, 6, 3600);
      return json(await accounts.forgotPassword((await readJson(req, accounts.forgotSchema)).email));
    }
    case 'reset': {
      await rateLimit(`reset:${ip}`, 10, 3600);
      const input = await readJson(req, accounts.resetSchema);
      return json(await accounts.resetPassword(input.token, input.password));
    }
    case 'profile': {
      const user = await requireUser();
      return json(await accounts.updateProfile(user.id, await readJson(req, accounts.profileSchema)));
    }
    case 'password': {
      const user = await requireUser();
      await rateLimit(`password:${user.id}`, 6, 3600);
      const input = await readJson(req, accounts.changePasswordSchema);
      return json(await accounts.changePassword(user.id, input.current, input.next, ua));
    }
    default:
      throw notFound();
  }
});

// Google Sign-In. Failures come back to /login with a short reason code (never provider details).
export async function GET(req: Request, ctx: { params: Promise<{ op: string }> }) {
  const { op } = await ctx.params;
  const url = new URL(req.url);
  const to = (path: string) => NextResponse.redirect(new URL(path, env().APP_URL), { status: 303, headers: { 'cache-control': 'no-store' } });
  if (op !== 'google' && op !== 'google-callback') return json({ ok: false, code: 'not_found', message: l('Олдсонгүй.', 'Not found.') }, 404);
  if (!googleEnabled()) return to('/login?error=google_unavailable');
  try {
    if (op === 'google') {
      await rateLimit(`google:${clientIp(req)}`, 30, 600);
      return NextResponse.redirect(await googleStart(url.searchParams.get('next')), { status: 303, headers: { 'cache-control': 'no-store' } });
    }
    return to(await googleFinish(url.searchParams, req.headers.get('user-agent')));
  } catch (err) {
    if (err instanceof GoogleError) return to(`/login?error=google_${err.code}`);
    console.error('[api] google', err instanceof Error ? err.message : 'unknown error');
    return to('/login?error=google_failed');
  }
}
