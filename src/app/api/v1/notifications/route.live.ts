import { and, desc, eq, sql } from 'drizzle-orm';
import { z } from 'zod';
import type { NotificationPage } from '@/lib/notification-contract';
import { l } from '@/lib/i18n/core';
import { dispatch } from '@/server/actions';
import { requireUser } from '@/server/auth/session';
import { getDb, schema } from '@/server/db/client';
import { bad, handle, json, readJson } from '@/server/http';
import { rateLimit } from '@/server/rate-limit';

export const dynamic = 'force-dynamic';

const id = z.string().min(1).max(100);
const pagination = z.object({
  limit: z.string().regex(/^\d{1,2}$/).transform(Number).pipe(z.number().int().min(1).max(50)).optional(),
  cursor: id.optional(),
});
const markRead = z.object({ notificationId: id });

export const GET = handle(async (req) => {
  const user = await requireUser();
  await rateLimit('notifications-read:' + user.id, 120, 60);
  const params = new URL(req.url).searchParams;
  const query = pagination.safeParse({ limit: params.get('limit') ?? undefined, cursor: params.get('cursor') ?? undefined });
  if (!query.success) throw bad(l('Хуудасны тохиргоо буруу байна.', 'Invalid pagination.'), 'validation');
  const { cursor, limit = 20 } = query.data;
  const db = await getDb();
  const n = schema.notifications;
  const own = eq(n.userId, user.id);
  const older = cursor ? sql`(${n.createdAt}, ${n.id}) < (
    select created_at, id from public.notifications where user_id = ${user.id} and id = ${cursor}
  )` : undefined;
  const rows = await db.select({
    id: n.id, kind: n.kind, mn: n.messageMn, en: n.messageEn, createdAt: n.createdAt, readAt: n.readAt,
  }).from(n).where(and(own, older)).orderBy(desc(n.createdAt), desc(n.id)).limit(limit + 1);
  const items = rows.slice(0, limit).map(({ id, kind, mn, en, createdAt, readAt }) => ({
    id, kind, message: { mn, en }, createdAt: createdAt.toISOString(), readAt: readAt?.toISOString() ?? null,
  }));
  const page: NotificationPage = { ok: true, items, nextCursor: rows.length > limit ? items[limit - 1].id : null };
  return json(page);
});

export const PATCH = handle(async (req) => {
  const user = await requireUser();
  await rateLimit('notifications-update:' + user.id, 120, 60);
  await dispatch(user, 'markNoticeRead', await readJson(req, markRead));
  return json({ ok: true });
});
