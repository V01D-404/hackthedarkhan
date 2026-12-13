// Route-handler plumbing: bilingual errors, same-origin check, JSON parsing, safe 500s.
import { NextResponse } from 'next/server';
import type { ZodType } from 'zod';
import { portalRoutingEnabled } from './portal-hosts';
import { l, type L } from '@/lib/i18n/core';

export class HttpError extends Error {
  constructor(
    public status: number,
    public msg: L,
    public code = 'error',
  ) {
    super(msg.en);
  }
}

export const bad = (msg: L, code = 'invalid') => new HttpError(400, msg, code);
export const unauthorized = () => new HttpError(401, l('Нэвтрэх шаардлагатай.', 'Please sign in.'), 'unauthorized');
export const forbidden = () => new HttpError(403, l('Энэ үйлдлийг хийх эрхгүй.', 'You are not allowed to do this.'), 'forbidden');
export const notFound = () => new HttpError(404, l('Олдсонгүй.', 'Not found.'), 'not_found');
export const tooMany = () => new HttpError(429, l('Хэт олон оролдлого. Түр хүлээгээд дахин оролдоно уу.', 'Too many attempts. Please wait and try again.'), 'rate_limited');

export const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { 'cache-control': 'no-store' } });

const badOrigin = () => new HttpError(403, l('Хүсэлтийн эх сурвалж зөвшөөрөгдөөгүй.', 'Request origin not allowed.'), 'bad_origin');

/** CSRF defence in depth (cookies are SameSite=Lax): state-changing requests must come from our own origin. */
export function assertSameOrigin(req: Request) {
  if (req.method === 'GET' || req.method === 'HEAD') return;
  const origin = req.headers.get('origin');
  const portals = portalRoutingEnabled();
  const host = portals ? req.headers.get('host') : req.headers.get('x-forwarded-host') ?? req.headers.get('host');
  if (origin) {
    let originHost = '';
    try {
      const parsed = new URL(origin);
      if (!portals || parsed.origin === origin && parsed.protocol === 'https:') originHost = parsed.host;
    } catch {
      /* malformed */
    }
    if (originHost !== host) throw badOrigin();
    return;
  }
  const site = req.headers.get('sec-fetch-site');
  if (site && site !== 'same-origin' && site !== 'none') throw badOrigin();
}

export async function readJson<T>(req: Request, schema: ZodType<T>): Promise<T> {
  if (!(req.headers.get('content-type') ?? '').includes('application/json')) throw bad(l('JSON хүсэлт шаардлагатай.', 'A JSON request is required.'));
  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    throw bad(l('Хүсэлтийн бүтэц буруу.', 'Malformed request.'));
  }
  const parsed = schema.safeParse(raw);
  if (!parsed.success) throw new HttpError(400, l('Оруулсан мэдээлэл буруу байна.', 'The submitted data is invalid.'), 'validation');
  return parsed.data;
}

export const clientIp = (req: Request) => (req.headers.get('x-forwarded-for') ?? '').split(',')[0].trim() || 'local';

/** Wraps a handler: same-origin check, typed errors → JSON, unknown errors → generic 500 (details only in the server log). */
export function handle<A extends unknown[]>(fn: (req: Request, ...args: A) => Promise<Response>) {
  return async (req: Request, ...args: A): Promise<Response> => {
    const requestId = crypto.randomUUID();
    let response: Response;
    try {
      assertSameOrigin(req);
      response = await fn(req, ...args);
    } catch (err) {
      if (err instanceof HttpError) {
        response = json({ ok: false, code: err.code, message: err.msg }, err.status);
      } else {
        // Driver messages may include bound parameters. Keep the server log free of user data.
        const cause = err instanceof Error ? err.cause : null;
        const status = (cause as { code?: string } | null)?.code ?? (err as { code?: string } | null)?.code;
        const sqlState = typeof status === 'string' && /^[A-Z0-9]{5}$/.test(status) ? status : undefined;
        // Database rule triggers (migration 0025) are a second line of defence behind the server checks.
        const dbMessage = String((cause as { message?: string } | null)?.message ?? (err as { message?: string } | null)?.message ?? '');
        if (sqlState === '23514' && dbMessage.startsWith('htd_rule: ')) {
          response = json({ ok: false, code: dbMessage.slice(10), message: l('Арга хэмжээний дүрмийн хязгаарт хүрсэн.', 'An event rule limit was reached.') }, 409);
          try { response.headers.set('x-request-id', requestId); } catch {}
          return response;
        }
        console.error('[api] request failed', { requestId, method: req.method, sqlState });
        response = json({ ok: false, code: 'server_error', message: l('Серверийн алдаа гарлаа. Дахин оролдоно уу.', 'Server error. Please try again.') }, 500);
      }
    }
    // Some handlers return fetch responses with immutable headers.
    try {
      response.headers.set('x-request-id', requestId);
    } catch {
      const headers = new Headers(response.headers);
      headers.set('x-request-id', requestId);
      return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
    }
    return response;
  };
}
