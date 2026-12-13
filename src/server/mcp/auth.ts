// Staff bearer tokens for the protected HTD MCP tools. Only the SHA-256 hash is stored; the token is shown once.
// Every protected call re-checks the token, the account and the current event grant in the database.
import { and, desc, count, eq, gt, isNull } from 'drizzle-orm';
import { z } from 'zod';
import { DARKHAN } from '@/lib/darkhan';
import { l } from '@/lib/i18n/core';
import { isOwnerEmail, staffAllowed } from '../access-policy';
import { hashToken, newToken } from '../auth/password';
import { getDb, schema as s, type Tx } from '../db/client';
import { forbidden, HttpError, notFound } from '../http';
import { can, darkhanAdmin, resolveScope, type Actor } from '../os-access';

export const MCP_TOKEN_PREFIX = 'htdmcp_';
export const MAX_ACTIVE_TOKENS = 5;
const TOKEN_FORMAT = /^htdmcp_[A-Za-z0-9_-]{43}$/;

export const tokenCreateInput = z
  .object({
    label: z.string().trim().min(1).max(60).regex(/^[\p{L}\p{M}\d ._–-]+$/u),
    days: z.number().int().min(1).max(30).default(7),
  })
  .strict();
export const tokenRevokeInput = z.object({ id: z.string().uuid() }).strict();

export const newMcpToken = () => MCP_TOKEN_PREFIX + newToken(32);
export const hashMcpToken = (token: string) => hashToken(token);

/** The bearer credential of a request: null when absent, '' when present but malformed. */
export function bearerToken(req: Request): string | null {
  const header = req.headers.get('authorization');
  if (header == null) return null;
  const match = /^Bearer[ ]+(\S+)\s*$/i.exec(header);
  return match && TOKEN_FORMAT.test(match[1]) ? match[1] : '';
}

/**
 * Staff who may use the protected aggregate tools: founder, or an event-scoped organizer grant for the
 * Darkhan event (needs `event.manage`; Darkhan admin/super admin grants alone no longer confer it, see os-access).
 */
export function mcpStaff(actor: Actor, scope: { organizationId: string | null; eventId: string | null }) {
  if (!actor.mfa) return false;
  if (actor.founder) return true;
  const qualifying = actor.grants.filter(
    (g) => (g.role === 'organizer' && g.eventId === DARKHAN) || g.role === 'admin' || g.role === 'super_admin',
  );
  return can({ ...actor, grants: qualifying }, 'event.manage', scope);
}

export const darkhanScope = (tx: Tx) => resolveScope(tx, { kind: 'event', id: DARKHAN });

/**
 * Verifies a raw token. Returns the user id of a currently authorised staff member, or null.
 * Checks: hash match, event, not revoked, not expired, account exists, verified, not disabled, TOTP enrolled
 * (and not re-enrolled since the token was issued), and a current organizer/admin grant.
 */
export async function verifyMcpToken(raw: string | null): Promise<{ userId: string } | null> {
  if (!raw || !TOKEN_FORMAT.test(raw)) return null;
  const db = await getDb();
  const now = new Date();
  const hash = hashMcpToken(raw);
  const userId = await db.transaction(async (tx) => {
    const [row] = await tx
      .select({
        id: s.osMcpTokens.id,
        userId: s.osMcpTokens.userId,
        createdAt: s.osMcpTokens.createdAt,
        email: s.users.email,
        verified: s.users.emailVerifiedAt,
        disabled: s.users.disabledAt,
        totp: s.users.totpEnabledAt,
      })
      .from(s.osMcpTokens)
      .innerJoin(s.users, eq(s.users.id, s.osMcpTokens.userId))
      .where(
        and(
          eq(s.osMcpTokens.hash, hash),
          eq(s.osMcpTokens.eventId, DARKHAN),
          isNull(s.osMcpTokens.revokedAt),
          gt(s.osMcpTokens.expiresAt, now),
        ),
      );
    if (!row || !(await staffAuthority(tx, { ...row, id: row.userId }, row.createdAt))) return null;
    await tx.update(s.osMcpTokens).set({ lastUsedAt: now }).where(eq(s.osMcpTokens.id, row.id));
    return row.userId;
  });
  return userId ? { userId } : null;
}

type AccountState = { id: string; email: string; verified: Date | null; disabled: Date | null; totp: Date | null };

/**
 * Current authority of an account for the protected tools, re-read from the database for every credential
 * check (staff tokens and OAuth grants alike). `issuedAt` is when the credential was issued: a TOTP
 * re-enrolment after it invalidates the credential.
 */
export async function staffAuthority(tx: Tx, account: AccountState, issuedAt: Date) {
  if (!account.verified || account.disabled || !account.totp || account.totp > issuedAt) return false;
  let founder = false;
  if (isOwnerEmail(account.email)) {
    const [legacyAdmin] = await tx
      .select({ admitted: s.userRoles.staffAuthorized })
      .from(s.userRoles)
      .where(and(eq(s.userRoles.userId, account.id), eq(s.userRoles.role, 'admin')));
    founder = !!legacyAdmin && (legacyAdmin.admitted || staffAllowed(account.email));
  }
  const grants = await tx.select().from(s.scopedRoleGrants).where(eq(s.scopedRoleGrants.userId, account.id));
  const actor: Actor = { id: account.id, founder, mfa: true, grants, adminApproved: darkhanAdmin(account.email) };
  return mcpStaff(actor, await darkhanScope(tx));
}

const tokenColumns = {
  id: s.osMcpTokens.id,
  label: s.osMcpTokens.label,
  createdAt: s.osMcpTokens.createdAt,
  expiresAt: s.osMcpTokens.expiresAt,
  lastUsedAt: s.osMcpTokens.lastUsedAt,
  revokedAt: s.osMcpTokens.revokedAt,
};
const own = (actor: Actor) => and(eq(s.osMcpTokens.userId, actor.id), eq(s.osMcpTokens.eventId, DARKHAN));

async function requireMcpStaff(tx: Tx, actor: Actor) {
  const scope = await darkhanScope(tx);
  if (!mcpStaff(actor, scope)) throw forbidden();
  return scope;
}

/** Own tokens only, never the hash. */
export async function listMcpTokens(tx: Tx, actor: Actor) {
  await requireMcpStaff(tx, actor);
  // Keep every revocable token visible even after more than 50 rotations.
  const active = and(isNull(s.osMcpTokens.revokedAt), gt(s.osMcpTokens.expiresAt, new Date()))!;
  return tx.select(tokenColumns).from(s.osMcpTokens).where(own(actor))
    .orderBy(desc(active), desc(s.osMcpTokens.createdAt)).limit(50);
}

/** Caller must hold the exclusive account lock (withActor with the caller as target) so the cap holds under concurrency. */
export async function createMcpToken(tx: Tx, actor: Actor, input: z.infer<typeof tokenCreateInput>) {
  const scope = await requireMcpStaff(tx, actor);
  const now = new Date();
  const [active] = await tx
    .select({ n: count() })
    .from(s.osMcpTokens)
    .where(and(own(actor), isNull(s.osMcpTokens.revokedAt), gt(s.osMcpTokens.expiresAt, now)));
  if (active.n >= MAX_ACTIVE_TOKENS) {
    throw new HttpError(
      409,
      l('Идэвхтэй түлхүүр 5-аас хэтрэхгүй. Хуучныг цуцална уу.', 'At most 5 active tokens. Revoke an old one first.'),
      'token_limit',
    );
  }
  const token = newMcpToken();
  const [created] = await tx
    .insert(s.osMcpTokens)
    .values({
      eventId: DARKHAN,
      userId: actor.id,
      hash: hashMcpToken(token),
      label: input.label,
      expiresAt: new Date(now.getTime() + input.days * 86_400_000),
    })
    .returning(tokenColumns);
  await tx.insert(s.osAudit).values({ ...scope, actorId: actor.id, action: 'mcp_token_created', subject: created.id });
  return { ...created, token };
}

/** Revoking needs only the caller's own MFA session, so a former staff member can still disable a leaked token. */
export async function revokeMcpToken(tx: Tx, actor: Actor, id: string) {
  if (!actor.mfa) throw forbidden();
  const scope = await darkhanScope(tx);
  const [revoked] = await tx
    .update(s.osMcpTokens)
    .set({ revokedAt: new Date() })
    .where(and(own(actor), eq(s.osMcpTokens.id, id), isNull(s.osMcpTokens.revokedAt)))
    .returning(tokenColumns);
  if (!revoked) throw notFound();
  await tx.insert(s.osAudit).values({ ...scope, actorId: actor.id, action: 'mcp_token_revoked', subject: revoked.id });
  return revoked;
}
