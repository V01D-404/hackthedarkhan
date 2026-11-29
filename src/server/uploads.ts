// Private evidence uploads. Files are stored outside the web root under random keys, served only
// through an authorised route, never executed, and limited by type (checked by magic bytes) and size.
import { randomUUID } from 'node:crypto';
import path from 'node:path';
import { and, eq, isNull, sql } from 'drizzle-orm';
import { l } from '@/lib/i18n/core';
import { audit } from './audit';
import { hasRole, type SessionUser } from './auth/session';
import { getDb, schema as s } from './db/client';
import { evidenceLimit, getEvidence, putEvidence, removeEvidence } from './evidence-storage';
import { bad, forbidden, HttpError, notFound } from './http';
import { getSettings, submissionsClosed } from './view';

const TYPES: { mime: string; ext: string; magic: (b: Buffer) => boolean }[] = [
  { mime: 'image/png', ext: 'png', magic: (b) => b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) },
  { mime: 'image/jpeg', ext: 'jpg', magic: (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  { mime: 'image/webp', ext: 'webp', magic: (b) => b.subarray(0, 4).toString('latin1') === 'RIFF' && b.subarray(8, 12).toString('latin1') === 'WEBP' },
  { mime: 'application/pdf', ext: 'pdf', magic: (b) => b.subarray(0, 5).toString('latin1') === '%PDF-' },
];
const MAX_FILES = 6;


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
  const maxBytes = evidenceLimit() * 1024 * 1024;
  if (file.size === 0 || file.size > maxBytes) throw bad(l(`Файл ${evidenceLimit()} MB-аас хэтрэхгүй байх ёстой.`, `Files must be at most ${evidenceLimit()} MB.`));
  const buf = Buffer.from(await file.arrayBuffer());
  const type = TYPES.find((t) => t.magic(buf)); // decided by content, not by the client-supplied name or MIME
  if (!type) throw bad(l('Зөвхөн PNG, JPG, WEBP зураг эсвэл PDF файл хүлээн авна.', 'Only PNG, JPG, WEBP images or PDF files are accepted.'));
  const key = `${randomUUID()}.${type.ext}`;
  const safeName = path.basename(file.name).replace(/[^\w.\- ()Ѐ-ӿ]/g, '_').slice(0, 100) || `file.${type.ext}`;
  let written = false;
  try {
    return await db.transaction(async (tx) => {
      await tx.execute(sql`select id from projects where id = ${project.id} for update`);
      const existing = await tx.select({ id: s.submissionAssets.id }).from(s.submissionAssets).where(eq(s.submissionAssets.projectId, project.id)).limit(MAX_FILES);
      if (existing.length >= MAX_FILES) throw bad(l(`Хамгийн ихдээ ${MAX_FILES} файл.`, `At most ${MAX_FILES} files.`));
      await putEvidence(key, buf, type.mime);
      written = true;
      const [row] = await tx.insert(s.submissionAssets).values({
        projectId: project.id, uploadedBy: user.id, fileName: safeName,
        contentType: type.mime, sizeBytes: buf.length, storageKey: key,
      }).returning({ id: s.submissionAssets.id });
      await audit(tx, user.id, 'submit', l('Нотлох файл нэмэгдлээ.', 'Evidence added.'), 'project', project.id);
      return { id: row.id, fileName: safeName };
    });
  } catch (error) {
    if (written) await removeEvidence(key).catch(() => undefined);
    throw error;
  }
}

/** Who may read a file: members of the owning team, judges assigned to that project, organizers. */
export async function readUpload(user: SessionUser, assetId: string) {
  const db = await getDb();
  const [asset] = await db.select().from(s.submissionAssets).where(eq(s.submissionAssets.id, assetId));
  if (!asset) throw notFound();
  const [project] = await db.select().from(s.projects).where(eq(s.projects.id, asset.projectId));
  if (!project) throw notFound();
  let allowed = hasRole(user, 'organizer') || (await teamOfUser(user.id)) === project.teamId;
  if (!allowed && user.roles.includes('judge')) {
    const [a] = await db.select().from(s.judgeAssignments).where(and(eq(s.judgeAssignments.projectId, project.id), eq(s.judgeAssignments.judgeId, user.id), eq(s.judgeAssignments.status, 'open')));
    allowed = !!a && !(await db.select({ id: s.judgeConflicts.id }).from(s.judgeConflicts).where(eq(s.judgeConflicts.assignmentId, a.id))).length;
  }
  if (!allowed) throw notFound(); // do not reveal that the file exists
  if (asset.safetyStatus !== 'cleared') throw new HttpError(423, l('Файл аюулгүй байдлын шалгалтад байна эсвэл татахыг хориглосон.', 'This file is quarantined or blocked.'), 'evidence_quarantined');
  const data = await getEvidence(asset.storageKey);
  return { data, contentType: asset.contentType, fileName: asset.fileName };
}

export async function listUploads(user: SessionUser) {
  const teamId = await teamOfUser(user.id);
  if (!teamId) return [];
  const db = await getDb();
  const rows = await db
    .select({ id: s.submissionAssets.id, fileName: s.submissionAssets.fileName, sizeBytes: s.submissionAssets.sizeBytes, safetyStatus: s.submissionAssets.safetyStatus })
    .from(s.submissionAssets)
    .innerJoin(s.projects, eq(s.projects.id, s.submissionAssets.projectId))
    .where(eq(s.projects.teamId, teamId));
  return rows;
}
