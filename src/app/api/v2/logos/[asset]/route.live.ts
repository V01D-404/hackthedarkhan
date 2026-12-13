// Sponsor logos. GET serves the stored (re-encoded PNG) image: approved logos to anyone, others only to
// organizer-space staff or the uploader. POST /api/v2/logos/new uploads a PNG, WebP or SVG logo as a sponsor
// of this event or as organizer staff on a sponsor's behalf; it always starts pending review.
import { display } from '@/lib/darkhan';
import { l } from '@/lib/i18n/core';
import { getDb } from '@/server/db/client';
import { handle, notFound, json, bad, forbidden } from '@/server/http';
import { requireUser } from '@/server/auth/session';
import { withActor } from '@/server/os-management';
import { rateLimit } from '@/server/rate-limit';
import { logoImage, mayPreview, normalizeLogo, readLimited, storeLogo, uploadRole } from '@/server/darkhan-sponsors';

export const dynamic = 'force-dynamic';
type Context = { params: Promise<{ asset: string }> };
const ASSET = /^[a-zA-Z0-9_-]+\.png$/;

export const GET = handle(async (_req: Request, { params }: Context) => {
  const { asset } = await params;
  if (!ASSET.test(asset)) throw notFound();
  const row = await logoImage(await getDb(), asset);
  if (row.status !== 'approved') {
    const allowed = await withActor(await requireUser(), (tx, a) => mayPreview(tx, a, row.ownerId));
    if (!allowed) throw forbidden();
  }
  return new Response(new Uint8Array(row.image), {
    headers: {
      'Content-Type': 'image/png',
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'private, no-store',
      'Content-Security-Policy': "default-src 'none'",
      'Content-Disposition': 'inline; filename="logo.png"',
    },
  });
});

export const POST = handle(async (req: Request, { params }: Context) => {
  if ((await params).asset !== 'new') throw notFound();
  const user = await requireUser();
  await rateLimit('logo:' + user.id, 20, 3600);
  let name = '';
  try {
    name = decodeURIComponent(req.headers.get('x-logo-alt') ?? '');
  } catch {}
  const alt = display.safeParse(name);
  if (!alt.success) throw bad(l('Түншийн нэрээ шалгана уу.', 'Check the partner name.'));
  // Authorise before reading the body, then again inside the write transaction.
  await withActor(user, (tx, a) => uploadRole(tx, a));
  const image = await normalizeLogo(await readLimited(req), (req.headers.get('content-type') ?? '').split(';')[0].trim());
  const item = await withActor(user, (tx, a) => storeLogo(tx, a, alt.data, image));
  return json({ ok: true, item }, 201);
});
