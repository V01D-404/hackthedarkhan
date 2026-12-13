import { and, eq } from 'drizzle-orm';
import { DARKHAN as eventId, operation } from '@/lib/darkhan';
import { schema as s, getDb } from '@/server/db/client';
import { handle, notFound, json, bad } from '@/server/http';
import { l } from '@/lib/i18n/core';
import { requireUser } from '@/server/auth/session';
import { withActor } from '@/server/os-management';
import { requirePermission, resolveScope } from '@/server/os-access';
import { normalizeChatImage } from '@/server/chat-image';
import { rateLimit } from '@/server/rate-limit';

export const dynamic = 'force-dynamic';
type Context = { params: Promise<{ asset: string }> };
export const GET = handle(async (_req: Request, { params }: Context) => {
  const { asset } = await params;
  const [row] = await (
    await getDb()
  )
    .select()
    .from(s.osLogos)
    .where(and(eq(s.osLogos.asset, asset), eq(s.osLogos.eventId, eventId)));
  if (!row) throw notFound();
  if (!row.details.approved)
    await withActor(await requireUser(), async (tx, a) =>
      requirePermission(a, 'event.manage', await resolveScope(tx, { kind: 'event', id: eventId })),
    );
  return new Response(new Uint8Array(row.image), {
    headers: {
      'Content-Type': 'image/png',
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'private, no-store',
      'Content-Security-Policy': "default-src 'none'",
    },
  });
});
export const POST = handle(async (req: Request, { params }: Context) => {
  if ((await params).asset !== 'new') throw notFound();
  const user = await requireUser();
  await rateLimit('logo:' + user.id, 20, 3600);
  const asset = crypto.randomUUID() + '.png';
  const parsed = operation.safeParse({
    action: 'logo',
    asset,
    alt: decodeURIComponent(req.headers.get('x-logo-alt') ?? ''),
    position: 0,
    link: '',
    approved: false,
  });
  if (!parsed.success || parsed.data.action !== 'logo') throw bad(l('Тайлбараа шалгана уу.', 'Check the label.'));
  const details = parsed.data;
  await withActor(user, async (tx, a) =>
    requirePermission(a, 'event.manage', await resolveScope(tx, { kind: 'event', id: eventId })),
  );
  const image = await normalizeChatImage(req);
  await withActor(user, async (tx, a) => {
    const scope = await resolveScope(tx, { kind: 'event', id: eventId });
    requirePermission(a, 'event.manage', scope);
    await tx.insert(s.osLogos).values({ eventId, asset, details, image });
    await tx.insert(s.osAudit).values({ ...scope, actorId: a.id, action: 'logo_uploaded', subject: asset });
  });
  return json({ ok: true });
});
