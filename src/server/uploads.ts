// Private evidence uploads. Files are stored outside the web root under random keys, served only
// through an authorised route, never executed, and limited by type (checked by magic bytes) and size.
import { randomUUID } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { and, eq, isNull, sql } from 'drizzle-orm';
import { l } from '@/lib/i18n/core';
import { audit } from './audit';
import { hasRole, type SessionUser } from './auth/session';
import { getDb, schema as s } from './db/client';
import { env } from './env';
import { bad, forbidden, HttpError, notFound } from './http';
import { getSettings, submissionsClosed } from './view';

const TYPES: { mime: string; ext: string; magic: (b: Buffer) => boolean }[] = [
  { mime: 'image/png', ext: 'png', magic: (b) => b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) },
  { mime: 'image/jpeg', ext: 'jpg', magic: (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  { mime: 'image/webp', ext: 'webp', magic: (b) => b.subarray(0, 4).toString('latin1') === 'RIFF' && b.subarray(8, 12).toString('latin1') === 'WEBP' },
  { mime: 'application/pdf', ext: 'pdf', magic: (b) => b.subarray(0, 5).toString('latin1') === '%PDF-' },
];
const MAX_FILES = 6;

const root = () => path.resolve(env().UPLOAD_DIR);

async function teamOfUser(userId: string) {
  const db = await getDb();
  const [row] = await db
    .select({ teamId: s.teamMemberships.teamId })
    .from(s.applications)
    .innerJoin(s.teamMemberships, and(eq(s.teamMemberships.applicationId, s.applications.id), isNull(s.teamMemberships.leftAt)))
    .where(and(eq(s.applications.userId, userId), eq(s.applications.status, 'accepted')));
  return row?.teamId ?? null;
}

export async function saveUpload(user: SessionUser, file: File) {
  const teamId = await teamOfUser(user.id);
  if (!teamId) throw forbidden();
  const db = await getDb();
  const [project] = await db.select().from(s.projects).where(eq(s.projects.teamId, teamId));
  if (!project) throw bad(l('Эхлээд төслөө ноорог болгон хадгална уу.', 'Save your project as a draft first.'));
  if (submissionsClosed(await getSettings())) throw new HttpError(403, l('Илгээлтийн хугацаа дууссан.', 'The submission deadline has passed.'), 'deadline');
  const maxBytes = env().MAX_UPLOAD_MB * 1024 * 1024;
  if (file.size === 0 || file.size > maxBytes) throw bad(l(`Файл ${env().MAX_UPLOAD_MB} MB-аас хэтрэхгүй байх ёстой.`, `Files must be at most ${env().MAX_UPLOAD_MB} MB.`));
  const buf = Buffer.from(await file.arrayBuffer());
  const type = TYPES.find((t) => t.magic(buf)); // decided by content, not by the client-supplied name or MIME
  if (!type) throw bad(l('Зөвхөн PNG, JPG, WEBP зураг эсвэл PDF файл хүлээн авна.', 'Only PNG, JPG, WEBP images or PDF files are accepted.'));
  const existing = (await db.execute(sql`select count(*)::int as n from submission_assets where project_id = ${project.id}`)) as unknown as { rows: { n: number }[] };
  if (Number(existing.rows[0]?.n ?? 0) >= MAX_FILES) throw bad(l(`Хамгийн ихдээ ${MAX_FILES} файл.`, `At most ${MAX_FILES} files.`));
  const key = `${randomUUID()}.${type.ext}`;
  await mkdir(root(), { recursive: true });
  await writeFile(path.join(root(), key), buf, { flag: 'wx' });
  const safeName = path.basename(file.name).replace(/[^\w.\- ()Ѐ-ӿ]/g, '_').slice(0, 100) || `file.${type.ext}`;
  const [row] = await db.insert(s.submissionAssets).values({ projectId: project.id, uploadedBy: user.id, fileName: safeName, contentType: type.mime, sizeBytes: buf.length, storageKey: key }).returning({ id: s.submissionAssets.id });
  await audit(db, user.id, 'submit', l(`Нотлох файл нэмэгдсэн (${type.ext})`, `Evidence file added (${type.ext})`), 'project', project.id);
  return { id: row.id, fileName: safeName };
}

/** Who may read a file: members of the owning team, judges assigned to that project, organizers. */
export async function readUpload(user: SessionUser, assetId: string) {
  const db = await getDb();
  const [asset] = await db.select().from(s.submissionAssets).where(eq(s.submissionAssets.id, assetId));
  if (!asset) throw notFound();
  const [project] = await db.select().from(s.projects).where(eq(s.projects.id, asset.projectId));
  let allowed = hasRole(user, 'organizer') || (await teamOfUser(user.id)) === project.teamId;
  if (!allowed && user.roles.includes('judge')) {
    const [a] = await db.select().from(s.judgeAssignments).where(and(eq(s.judgeAssignments.projectId, project.id), eq(s.judgeAssignments.judgeId, user.id)));
    allowed = !!a;
  }
  if (!allowed) throw notFound(); // do not reveal that the file exists
  const data = await readFile(path.join(root(), path.basename(asset.storageKey)));
  return { data, contentType: asset.contentType, fileName: asset.fileName };
}

export async function listUploads(user: SessionUser) {
  const teamId = await teamOfUser(user.id);
  if (!teamId) return [];
  const db = await getDb();
  const rows = await db
    .select({ id: s.submissionAssets.id, fileName: s.submissionAssets.fileName, sizeBytes: s.submissionAssets.sizeBytes })
    .from(s.submissionAssets)
    .innerJoin(s.projects, eq(s.projects.id, s.submissionAssets.projectId))
    .where(eq(s.projects.teamId, teamId));
  return rows;
}
