import { z } from 'zod';
import { requireUser } from '@/server/auth/session';
import { handle, json, readJson } from '@/server/http';
import { notificationPreferences, updateNotificationPreferences } from '@/server/os-notifications';
import { rateLimit } from '@/server/rate-limit';

const input = z.object({ email: z.boolean() }).strict();

export const dynamic = 'force-dynamic';

export const GET = handle(async () => {
  const user = await requireUser();
  await rateLimit('notice-pref:' + user.id, 60, 60);
  return json({ ok: true, ...await notificationPreferences(user) });
});

export const PUT = handle(async req => {
  const user = await requireUser();
  await rateLimit('notice-pref:' + user.id, 60, 60);
  const data = await readJson(req, input);
  return json({ ok: true, ...await updateNotificationPreferences(user, data.email) });
});
