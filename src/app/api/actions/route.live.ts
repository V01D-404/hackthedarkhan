// POST /api/actions { type, payload } — every state-changing event operation goes through here.
// Auth → rate limit → role check → Zod validation → transaction → fresh role-scoped state.
import { z } from 'zod';
import { l } from '@/lib/i18n/core';
import { dispatch, isActionType } from '@/server/actions';
import { requireUser } from '@/server/auth/session';
import { bad, handle, HttpError, json, readJson } from '@/server/http';
import { rateLimit } from '@/server/rate-limit';
import { buildView } from '@/server/view';

export const dynamic = 'force-dynamic';

const body = z.object({ type: z.string().max(60), payload: z.unknown().optional() });

export const POST = handle(async (req) => {
  const user = await requireUser();
  await rateLimit(`act:${user.id}`, 240, 60);
  const { type, payload } = await readJson(req, body);
  if (!isActionType(type)) throw bad(l('Үл мэдэгдэх үйлдэл.', 'Unknown action.'), 'unknown_action');
  let ok = true;
  let status = 200;
  let message: unknown = '';
  let meta: Record<string, unknown> | undefined;
  let code: string | undefined;
  try {
    const result = await dispatch(user, type, payload);
    message = result.message;
    meta = result.meta;
    if (meta?.ok === false) ok = false; // a recorded refusal (e.g. duplicate ticket scan)
  } catch (err) {
    if (!(err instanceof HttpError)) throw err;
    ok = false;
    status = err.status;
    message = err.msg;
    code = err.code;
  }
  // Always return the authoritative state so the UI never shows a guess.
  const { state, extra } = await buildView(user);
  return json({ ok, code, message, meta, state, extra }, status);
});
