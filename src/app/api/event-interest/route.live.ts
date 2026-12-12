import { sql } from 'drizzle-orm';
import { z } from 'zod';
import { portal } from '@/lib/darkhan';
import { SKILLS } from '@/lib/demo/config';
import { l } from '@/lib/i18n/core';
import { hashToken } from '@/server/auth/password';
import { EVENT_ID, getDb } from '@/server/db/client';
import { bad, forbidden, handle, json, notFound, readJson, tooMany } from '@/server/http';

export const dynamic = 'force-dynamic';

const code = z.string().regex(/^[0-9a-f]{32}$/);
const join = z.object({ code, track: z.string().regex(/^[a-z][a-z0-9-]{0,39}$/), size: z.number().int().min(1).max(4) }).strict();
const skillEdit = z.object({ code, skills: z.array(z.string().refine((v) => SKILLS.some((s) => s.id === v))).min(1).max(4)
  .refine((v) => new Set(v).size === v.length) }).strict();
const asRows = <T>(value: unknown) => (value as { rows: T[] }).rows;

function rejectOversize(req: Request) {
  if (Number(req.headers.get('content-length') || 0) > 2048) throw bad(l('Хүсэлтийн хэмжээ хэтэрлээ.', 'Request is too large.'));
}

// This route never reads session/cookie, name, contact details or remote address.
// The request code is a capability; only its hash is stored.
export const POST = handle(async (req) => {
  if (portal) throw forbidden();
  rejectOversize(req);
  const input = await readJson(req, join);
  const db = await getDb();
  await db.transaction(async (tx) => {
    // Serialize the global abuse ceiling without storing an IP or identifier.
    const [event] = asRows<{ lifecycle: string }>(await tx.execute(sql`select lifecycle from event_settings where event_id = ${EVENT_ID} for update`));
    if (event?.lifecycle !== 'INTERNAL_TESTING') throw forbidden();
    const hash = hashToken(input.code);
    if (asRows(await tx.execute(sql`select 1 from anonymous_event_intake where code_hash=${hash}`)).length) return;
    const tracks = asRows(await tx.execute(sql`select 1 from tracks where id=${input.track} and event_id=${EVENT_ID} and not archived`));
    if (!tracks.length) throw bad(l('Энэ чиглэл хүсэлт авахгүй байна.', 'This track is not accepting requests.'));
    const [limits] = asRows<{ short: number; daily: number }>(await tx.execute(sql`
      select count(*) filter (where created_at > now() - interval '1 minute')::int as short, count(*)::int as daily
      from anonymous_event_intake where created_at > now() - interval '24 hours'
    `));
    if (limits.short >= 90 || limits.daily >= 900) throw tooMany();
    await tx.execute(sql`insert into anonymous_event_intake(code_hash, track_id, team_size) values(${hash},${input.track},${input.size})`);
  });
  return json({ ok: true, status: 'received' });
});

export const PATCH = handle(async (req) => {
  rejectOversize(req);
  const input = await readJson(req, skillEdit);
  const db = await getDb();
  const changed = asRows(await db.execute(sql`update anonymous_event_intake
    set skills=${JSON.stringify(input.skills)}::jsonb where code_hash=${hashToken(input.code)} returning 1`));
  if (!changed.length) throw notFound();
  return json({ ok: true });
});

export const DELETE = handle(async (req) => {
  rejectOversize(req);
  const input = await readJson(req, z.object({ code }).strict());
  const db = await getDb();
  await db.execute(sql`delete from anonymous_event_intake where code_hash=${hashToken(input.code)}`);
  return json({ ok: true });
});
