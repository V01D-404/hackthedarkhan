// GET /api/uploads/{id} — authorised download. Always sent as an attachment with nosniff, never inline HTML.
import { requireUser } from '@/server/auth/session';
import { handle } from '@/server/http';
import { readUpload } from '@/server/uploads';

export const dynamic = 'force-dynamic';

export const GET = handle(async (_req, ctx: { params: Promise<{ id: string }> }) => {
  const user = await requireUser();
  const { id } = await ctx.params;
  const f = await readUpload(user, id);
  return new Response(new Uint8Array(f.data), {
    headers: {
      'content-type': f.contentType,
      'content-disposition': `attachment; filename*=UTF-8''${encodeURIComponent(f.fileName)}`,
      'x-content-type-options': 'nosniff',
      'cache-control': 'private, no-store',
    },
  });
});
