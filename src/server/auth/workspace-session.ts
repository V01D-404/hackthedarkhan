import { and, eq, gt, isNull, lt } from 'drizzle-orm';
import type { WorkspaceHost } from '../portal-hosts';
import { getDb, schema } from '../db/client';
import { hashToken, newToken } from './password';

export async function issueHandoff(sessionId: string, host: WorkspaceHost, challenge: string) {
  const db = await getDb();
  const now = new Date();
  const code = newToken();
  return db.transaction(async (tx) => {
    const [source] = await tx.select({ id: schema.sessions.id }).from(schema.sessions)
      .where(and(eq(schema.sessions.id, sessionId), gt(schema.sessions.expiresAt, now))).for('share');
    if (!source) return null;
    await tx.delete(schema.workspaceSessions).where(and(
      eq(schema.workspaceSessions.sessionId, source.id),
      lt(schema.workspaceSessions.expiresAt, now),
    ));
    await tx.insert(schema.workspaceSessions).values({
      codeHash: hashToken(code), sessionId: source.id, host, challenge,
      expiresAt: new Date(now.getTime() + 60_000),
    });
    return code;
  });
}

export async function exchangeHandoff(host: WorkspaceHost, code: string, verifier: string) {
  const db = await getDb();
  const now = new Date();
  const token = newToken();
  return db.transaction(async (tx) => {
    const codeHash = hashToken(code);
    const eligible = and(
      eq(schema.workspaceSessions.codeHash, codeHash),
      eq(schema.workspaceSessions.host, host),
      eq(schema.workspaceSessions.challenge, hashToken(verifier)),
      isNull(schema.workspaceSessions.tokenHash),
      gt(schema.workspaceSessions.expiresAt, now),
    );
    const [handoff] = await tx.select({ sessionId: schema.workspaceSessions.sessionId })
      .from(schema.workspaceSessions).where(eligible);
    if (!handoff) return null;

    // Take the source lock first, in the same order as issuance and revocation.
    const [source] = await tx.select({ expiresAt: schema.sessions.expiresAt }).from(schema.sessions)
      .where(and(eq(schema.sessions.id, handoff.sessionId), gt(schema.sessions.expiresAt, now))).for('share');
    if (!source) return null;
    const expiresAt = source.expiresAt;
    const [used] = await tx.update(schema.workspaceSessions)
      .set({ tokenHash: hashToken(token), expiresAt }).where(eligible)
      .returning({ sessionId: schema.workspaceSessions.sessionId });
    return used ? { token, expiresAt } : null;
  });
}
