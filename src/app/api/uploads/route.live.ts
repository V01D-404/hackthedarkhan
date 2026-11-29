// POST /api/uploads (multipart "file") — private evidence upload for the caller's own project.
// GET  /api/uploads — the caller's team files.
import { l } from '@/lib/i18n/core';
import { requireUser } from '@/server/auth/session';
import { bad, handle, json } from '@/server/http';
import { rateLimit } from '@/server/rate-limit';
import { listUploads, saveUpload } from '@/server/uploads';

export const dynamic = 'force-dynamic';

export const GET = handle(async () => {
  const user = await requireUser();
  return json({ ok: true, files: await listUploads(user) });
});

export const POST = handle(async (req) => {
  const user = await requireUser();
  await rateLimit(`upload:${user.id}`, 20, 3600);
  const form = await req.formData().catch(() => null);
  const file = form?.get('file');
  if (!(file instanceof File)) throw bad(l('Файл сонгоно уу.', 'Choose a file.'));
  const saved = await saveUpload(user, file);
  return json({ ok: true, file: saved, message: l('Файлыг аюулгүй байдлын шалгалтад хадгаллаа.', 'File saved in quarantine pending a safety review.') });
});
