// Sponsor logos: upload (sponsor, or an organizer on their behalf), organizer review with a reason,
// deterministic display order, and the public strip. Every stored image is a re-encoded PNG:
// raster uploads are decoded and re-encoded, SVG is refused if it holds active or external content
// and is otherwise rasterised, so no uploaded markup is ever served.
import sharp from 'sharp';
import { and, asc, count, eq, ne } from 'drizzle-orm';
import { DARKHAN as eventId, operation, type Logo } from '@/lib/darkhan';
import { LOGO_MAX_BYTES, LOGO_MAX_SIDE, LOGO_MIN_SIDE, LOGO_TYPES, type OrgopsInput } from '@/lib/orgops';
import { l } from '@/lib/i18n/core';
import { schema as s, type Db, type Tx } from './db/client';
import { bad, forbidden, HttpError, notFound } from './http';
import { type Actor, resolveScope } from './os-access';
import { rolesFor } from './darkhan-access';
import { inOrgSpace, requireOrgSpace } from './darkhan-tasks';

type LogoOp = Extract<OrgopsInput, { op: `logo-${string}` }>;
export type LogoType = (typeof LOGO_TYPES)[number];
const OUTPUT_SIDE = 1024;
const PUBLIC_LIMIT = 50;
const SPONSOR_OPEN_LIMIT = 5;

const unsupported = () =>
  new HttpError(415, l('Зөвхөн PNG, WebP эсвэл SVG лого хүлээн авна.', 'Upload a PNG, WebP or SVG logo.'), 'logo_type');
const tooLarge = () => new HttpError(413, l('Лого 512 КБ-аас бага байх ёстой.', 'The logo must be under 512 KB.'), 'logo_size');
const badSize = () =>
  new HttpError(
    422,
    l(`Логоны хэмжээ ${LOGO_MIN_SIDE}–${LOGO_MAX_SIDE} пиксел байна.`, `Logo sides must be ${LOGO_MIN_SIDE}–${LOGO_MAX_SIDE} px.`),
    'logo_dimensions',
  );
const unsafeSvg = () =>
  new HttpError(
    422,
    l('SVG дотор скрипт, гадаад холбоос эсвэл идэвхтэй агуулга байна. Энгийн SVG эсвэл PNG оруулна уу.', 'The SVG contains scripts, external references or active content. Upload a plain SVG or a PNG.'),
    'logo_svg',
  );

/** Reads a request body with a hard byte cap (the Content-Length header is advisory only). */
export async function readLimited(req: Request, max = LOGO_MAX_BYTES) {
  if (Number(req.headers.get('content-length')) > max) throw tooLarge();
  if (!req.body) throw unsupported();
  const reader = req.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > max) throw tooLarge();
      chunks.push(value);
    }
  } finally {
    await reader.cancel().catch(() => undefined);
    reader.releaseLock();
  }
  return Buffer.concat(chunks, size);
}

// Anything that can run code, load another resource or smuggle markup is refused rather than "cleaned".
const SVG_FORBIDDEN = [
  /<script/i,
  /<foreignObject/i,
  /<!DOCTYPE/i,
  /<!ENTITY/i,
  /<\?(?!xml\s)/i, // processing instructions other than the XML declaration
  /<(iframe|embed|object|audio|video|image|feImage|animate|set|style|a)\b/i,
  /[\s/"']on[a-z]+\s*=/i,
  /javascript:|data:|vbscript:/i,
  /href\s*=\s*(?!["']?\s*#)/i,
  /url\(\s*(?!["']?\s*#)/i,
  /@import/i,
];
export function svgIsSafe(text: string) {
  if (!/^\s*(<\?xml[^>]*\?>\s*)?(<!--[\s\S]*?-->\s*)*<svg[\s>]/i.test(text)) return false;
  return !SVG_FORBIDDEN.some((re) => re.test(text));
}

const isPng = (b: Buffer) => b.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
const isWebp = (b: Buffer) => b.subarray(0, 4).toString('latin1') === 'RIFF' && b.subarray(8, 12).toString('latin1') === 'WEBP';

/** Validates and re-encodes an uploaded logo to a PNG within limits. Throws 413/415/422. */
export async function normalizeLogo(input: Buffer, type: string): Promise<Buffer> {
  if (!(LOGO_TYPES as readonly string[]).includes(type)) throw unsupported();
  if (input.length > LOGO_MAX_BYTES) throw tooLarge();
  if (!input.length) throw unsupported();
  let source = input;
  if (type === 'image/svg+xml') {
    const text = input.toString('utf8');
    if (text.includes('�') || text.includes('\0') || !svgIsSafe(text)) throw unsafeSvg();
    source = Buffer.from(text, 'utf8');
  } else if (type === 'image/png' ? !isPng(input) : !isWebp(input)) throw unsupported();
  const expected = type === 'image/svg+xml' ? 'svg' : type === 'image/png' ? 'png' : 'webp';
  let meta: Awaited<ReturnType<ReturnType<typeof sharp>['metadata']>>;
  const open = () => sharp(source, { failOn: 'warning', limitInputPixels: LOGO_MAX_SIDE * LOGO_MAX_SIDE, pages: 1 });
  try {
    meta = await open().metadata();
  } catch {
    throw expected === 'svg' ? unsafeSvg() : unsupported();
  }
  if (meta.format !== expected || (meta.pages ?? 1) !== 1) throw unsupported();
  const { width, height } = meta;
  if (!width || !height || width < LOGO_MIN_SIDE || height < LOGO_MIN_SIDE || width > LOGO_MAX_SIDE || height > LOGO_MAX_SIDE)
    throw badSize();
  let out: Buffer;
  try {
    out = await open()
      .resize({ width: OUTPUT_SIDE, height: OUTPUT_SIDE, fit: 'inside', withoutEnlargement: true })
      .toColourspace('srgb')
      .png({ compressionLevel: 9, palette: true })
      .toBuffer();
  } catch {
    throw unsupported();
  }
  if (out.length > LOGO_MAX_BYTES) throw tooLarge();
  return out;
}

async function audit(tx: Tx, actor: Actor, action: string, subject: string) {
  const scope = await resolveScope(tx, { kind: 'event', id: eventId });
  await tx.insert(s.osAudit).values({ ...scope, actorId: actor.id, action: 'logo_' + action, subject });
}

/** Who may upload: a sponsor of this event (MFA) or organizer-space staff. */
export async function uploadRole(tx: Tx, actor: Actor) {
  const roles = await rolesFor(tx, actor);
  if (roles.includes('org')) return 'org' as const;
  if (roles.includes('sponsor')) return 'sponsor' as const;
  throw forbidden();
}

export async function storeLogo(tx: Tx, actor: Actor, alt: string, image: Buffer) {
  const role = await uploadRole(tx, actor);
  if (role === 'sponsor') {
    const [open] = await tx
      .select({ n: count() })
      .from(s.osLogos)
      .where(and(eq(s.osLogos.eventId, eventId), eq(s.osLogos.ownerId, actor.id), ne(s.osLogos.status, 'rejected')));
    if (open.n >= SPONSOR_OPEN_LIMIT)
      throw new HttpError(409, l('Хянагдаж буй болон батлагдсан лого 5 хүртэл байна.', 'Up to 5 pending or approved logos.'), 'logo_limit');
  }
  const asset = crypto.randomUUID() + '.png';
  const parsed = operation.safeParse({ action: 'logo', asset, alt, position: 0, link: '', approved: false });
  if (!parsed.success || parsed.data.action !== 'logo') throw bad(l('Түншийн нэрээ шалгана уу.', 'Check the partner name.'));
  await tx.insert(s.osLogos).values({ eventId, asset, details: parsed.data, image, ownerId: actor.id, status: 'pending' });
  await audit(tx, actor, 'uploaded', asset);
  return { asset, status: 'pending' as const };
}

/** Image bytes for one asset: approved logos are public; others only for organizer space or the uploader. */
export async function logoImage(db: Db | Tx, asset: string) {
  const [row] = await db
    .select({ image: s.osLogos.image, status: s.osLogos.status, ownerId: s.osLogos.ownerId })
    .from(s.osLogos)
    .where(and(eq(s.osLogos.eventId, eventId), eq(s.osLogos.asset, asset)));
  if (!row) throw notFound();
  return row;
}

export async function mayPreview(tx: Tx, actor: Actor, ownerId: string | null) {
  return ownerId === actor.id || (await inOrgSpace(tx, actor));
}

const sorted = (db: Db | Tx, status?: 'approved') =>
  db
    .select()
    .from(s.osLogos)
    .where(and(eq(s.osLogos.eventId, eventId), status ? eq(s.osLogos.status, status) : undefined))
    .orderBy(asc(s.osLogos.position), asc(s.osLogos.createdAt), asc(s.osLogos.asset));

/** Public strip: approved only, deterministic order, no uploader or review data. */
export async function publicLogos(db: Db | Tx): Promise<Logo[]> {
  return (await sorted(db, 'approved')).slice(0, PUBLIC_LIMIT).map((r, i) => ({
    action: 'logo',
    asset: r.asset,
    alt: r.details.alt,
    link: r.details.link,
    position: i,
    approved: true,
  }));
}

const view = (r: typeof s.osLogos.$inferSelect) => ({
  asset: r.asset,
  alt: r.details.alt,
  link: r.details.link,
  status: r.status,
  reason: r.reason,
  position: r.position,
  createdAt: r.createdAt.toISOString(),
});
export type LogoView = ReturnType<typeof view> & { byOrganizer?: boolean };

/** Organizer review queue: approved in display order first, then pending, then rejected. */
export async function logoQueue(tx: Tx): Promise<LogoView[]> {
  const rows = await sorted(tx);
  const rank = { approved: 0, pending: 1, rejected: 2 } as const;
  return rows
    .map((r, i) => ({ r, i }))
    .sort((a, b) => rank[a.r.status] - rank[b.r.status] || a.i - b.i)
    .map(({ r }) => view(r));
}

/** A sponsor's own uploads with status and rejection reason. */
export async function ownLogos(tx: Tx, actor: Actor): Promise<LogoView[]> {
  const rows = await tx
    .select()
    .from(s.osLogos)
    .where(and(eq(s.osLogos.eventId, eventId), eq(s.osLogos.ownerId, actor.id)))
    .orderBy(asc(s.osLogos.createdAt), asc(s.osLogos.asset));
  return rows.map(view);
}

/** Renumbers approved logos 0..n-1 in their current order and mirrors status/order into details. */
async function renumber(tx: Tx, order?: string[]) {
  const approved = await sorted(tx, 'approved');
  const assets = order ?? approved.map((r) => r.asset);
  for (const [i, asset] of assets.entries()) {
    const row = approved.find((r) => r.asset === asset)!;
    await tx
      .update(s.osLogos)
      .set({ position: i, details: { ...row.details, position: Math.min(i, 99), approved: true } })
      .where(and(eq(s.osLogos.eventId, eventId), eq(s.osLogos.asset, asset)));
  }
}

async function lockLogos(tx: Tx) {
  await tx.select({ asset: s.osLogos.asset }).from(s.osLogos).where(eq(s.osLogos.eventId, eventId)).for('update');
}

export async function logoOperation(tx: Tx, actor: Actor, input: LogoOp) {
  await requireOrgSpace(tx, actor);
  await lockLogos(tx);
  const key = and(eq(s.osLogos.eventId, eventId), eq(s.osLogos.asset, input.asset));
  const [row] = await tx.select().from(s.osLogos).where(key);
  if (!row) throw notFound();
  if (input.op === 'logo-edit') {
    await tx.update(s.osLogos).set({ details: { ...row.details, alt: input.alt, link: input.link } }).where(key);
    await audit(tx, actor, 'edited', input.asset);
    return;
  }
  if (input.op === 'logo-review') {
    if (input.decision === 'rejected' && input.reason.trim().length < 3)
      throw bad(l('Татгалзсан шалтгаанаа бичнэ үү.', 'Give a reason for the rejection.'), 'reason');
    const approved = input.decision === 'approved';
    if (approved && row.status !== 'approved' && (await sorted(tx, 'approved')).length >= PUBLIC_LIMIT)
      throw new HttpError(409, l('Нийтлэх логоны тоо 50 хүртэл.', 'Up to 50 public logos.'), 'logo_limit');
    const last = (await sorted(tx, 'approved')).filter((r) => r.asset !== row.asset).length;
    await tx
      .update(s.osLogos)
      .set({
        status: input.decision,
        reason: input.decision === 'rejected' ? input.reason : '',
        position: approved ? (row.status === 'approved' ? row.position : last) : 0,
        reviewedBy: actor.id,
        reviewedAt: new Date(),
        details: { ...row.details, approved, position: approved ? Math.min(row.status === 'approved' ? row.position : last, 99) : 0 },
      })
      .where(key);
    await renumber(tx);
    await audit(tx, actor, input.decision, input.asset);
    return;
  }
  if (row.status !== 'approved')
    throw new HttpError(409, l('Зөвхөн батлагдсан логоны дарааллыг өөрчилнө.', 'Only approved logos have an order.'), 'logo_state');
  const order = (await sorted(tx, 'approved')).map((r) => r.asset);
  const i = order.indexOf(input.asset);
  const j = input.direction === 'up' ? i - 1 : i + 1;
  if (j < 0 || j >= order.length) return;
  [order[i], order[j]] = [order[j], order[i]];
  await renumber(tx, order);
  await audit(tx, actor, 'moved', input.asset + '/' + input.direction);
}

/** The earlier generic `logo` operation: alt/link edits plus approve or withdraw, kept for compatibility. */
export async function legacyLogo(tx: Tx, actor: Actor, input: Logo) {
  const [row] = await tx
    .select()
    .from(s.osLogos)
    .where(and(eq(s.osLogos.eventId, eventId), eq(s.osLogos.asset, input.asset)));
  if (!row) throw notFound();
  await logoOperation(tx, actor, { op: 'logo-edit', asset: input.asset, alt: input.alt, link: input.link });
  const target = input.approved ? 'approved' : row.status === 'rejected' ? 'rejected' : 'pending';
  if (target !== row.status)
    await logoOperation(tx, actor, { op: 'logo-review', asset: input.asset, decision: target, reason: row.reason });
}
