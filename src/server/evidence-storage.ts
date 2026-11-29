import { mkdir, readFile, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { hosted } from './access-policy';
import { env } from './env';

export const evidenceLimit = () => Math.min(env().MAX_UPLOAD_MB, 4);

function storage() {
  const { SUPABASE_URL, SUPABASE_SECRET_KEY, SUPABASE_STORAGE_BUCKET = 'project-evidence' } = process.env;
  if (!hosted() && !SUPABASE_URL) return null;
  if (!SUPABASE_URL || !SUPABASE_SECRET_KEY) throw new Error('Private evidence storage is not configured.');
  const origin = new URL(SUPABASE_URL);
  if (origin.protocol !== 'https:') throw new Error('Private evidence storage requires HTTPS.');
  const headers = { apikey: SUPABASE_SECRET_KEY,
    ...(SUPABASE_SECRET_KEY.startsWith('ey') ? { authorization: `Bearer ${SUPABASE_SECRET_KEY}` } : {}) };
  return { endpoint: `${origin.origin}/storage/v1/object`, bucket: encodeURIComponent(SUPABASE_STORAGE_BUCKET), headers };
}

export async function putEvidence(key: string, body: Buffer, type: string) {
  const target = storage();
  if (!target) {
    await mkdir(env().UPLOAD_DIR, { recursive: true });
    await writeFile(path.join(env().UPLOAD_DIR, key), body, { flag: 'wx' });
    return;
  }
  const response = await fetch(`${target.endpoint}/${target.bucket}/${encodeURIComponent(key)}`, {
    method: 'POST', headers: { ...target.headers, 'content-type': type, 'x-upsert': 'false' },
    body: new Uint8Array(body), signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) throw new Error('Evidence storage write failed.');
}

export async function getEvidence(key: string) {
  const target = storage();
  if (!target) return readFile(path.join(env().UPLOAD_DIR, path.basename(key)));
  const response = await fetch(`${target.endpoint}/authenticated/${target.bucket}/${encodeURIComponent(key)}`, {
    headers: target.headers, cache: 'no-store', signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) throw new Error('Evidence storage read failed.');
  return Buffer.from(await response.arrayBuffer());
}

export async function removeEvidence(key: string) {
  const target = storage();
  if (!target) return unlink(path.join(env().UPLOAD_DIR, path.basename(key)));
  await fetch(`${target.endpoint}/${target.bucket}`, {
    method: 'DELETE', headers: { ...target.headers, 'content-type': 'application/json' },
    body: JSON.stringify({ prefixes: [key] }), signal: AbortSignal.timeout(8000),
  });
}
