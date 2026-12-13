// Tables for the MCP OAuth work package (migration 0031_mcp_oauth).
// OAuth 2.1 for the staff MCP endpoint: dynamically registered clients, consent/authorization codes, grants
// (one refresh-token family each) and opaque tokens. Only SHA-256 hashes of codes, secrets and tokens are stored.
import { index, jsonb, pgTable, text, timestamp } from 'drizzle-orm/pg-core';
import { events } from './os-schema';
import { sessions, users } from './schema';

const id = () => text('id').primaryKey().$defaultFn(() => crypto.randomUUID());
const ts = (name: string) => timestamp(name, { withTimezone: true, mode: 'date' });
const createdAt = () => ts('created_at').notNull().defaultNow();

/** RFC 7591 registrations. `id` is the public client_id. Unused clients expire; use extends `expires_at`. */
export const osOauthClients = pgTable('os_oauth_clients', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  redirectUris: jsonb('redirect_uris').$type<string[]>().notNull(),
  authMethod: text('auth_method', { enum: ['none', 'client_secret_post', 'client_secret_basic'] }).notNull().default('none'),
  secretHash: text('secret_hash'),
  createdAt: createdAt(),
  lastUsedAt: ts('last_used_at'),
  expiresAt: ts('expires_at').notNull(),
});

/** One approved connection (user × client × resource). Revoking it revokes every token in its family. */
export const osOauthGrants = pgTable(
  'os_oauth_grants',
  {
    id: id(),
    eventId: text('event_id').notNull().references(() => events.id),
    clientId: text('client_id').notNull().references(() => osOauthClients.id, { onDelete: 'cascade' }),
    userId: text('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    scope: text('scope').notNull(),
    resource: text('resource').notNull(),
    createdAt: createdAt(),
    lastUsedAt: ts('last_used_at'),
    expiresAt: ts('expires_at').notNull(),
    revokedAt: ts('revoked_at'),
    revokeReason: text('revoke_reason', { enum: ['user', 'client', 'refresh_reuse', 'code_reuse'] }),
  },
  (t) => [index('os_oauth_grants_user_idx').on(t.userId, t.createdAt), index('os_oauth_grants_client_idx').on(t.clientId)],
);

/** A consent request (CSRF nonce bound to the session) that becomes a single-use authorization code on approval. */
export const osOauthCodes = pgTable(
  'os_oauth_codes',
  {
    id: id(),
    clientId: text('client_id').notNull().references(() => osOauthClients.id, { onDelete: 'cascade' }),
    userId: text('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    sessionId: text('session_id').notNull().references(() => sessions.id, { onDelete: 'cascade' }),
    requestHash: text('request_hash').notNull().unique(),
    codeHash: text('code_hash').unique(),
    redirectUri: text('redirect_uri').notNull(),
    state: text('state'),
    codeChallenge: text('code_challenge').notNull(),
    scope: text('scope').notNull(),
    resource: text('resource').notNull(),
    createdAt: createdAt(),
    expiresAt: ts('expires_at').notNull(),
    decidedAt: ts('decided_at'),
    usedAt: ts('used_at'),
    grantId: text('grant_id').references(() => osOauthGrants.id, { onDelete: 'set null' }),
  },
  (t) => [index('os_oauth_codes_client_idx').on(t.clientId), index('os_oauth_codes_expiry_idx').on(t.expiresAt)],
);

/** Opaque access and refresh tokens. A refresh token is single use (`used_at`); reuse revokes the grant. */
export const osOauthTokens = pgTable(
  'os_oauth_tokens',
  {
    id: id(),
    grantId: text('grant_id').notNull().references(() => osOauthGrants.id, { onDelete: 'cascade' }),
    kind: text('kind', { enum: ['access', 'refresh'] }).notNull(),
    hash: text('hash').notNull().unique(),
    createdAt: createdAt(),
    expiresAt: ts('expires_at').notNull(),
    usedAt: ts('used_at'),
    revokedAt: ts('revoked_at'),
  },
  (t) => [index('os_oauth_tokens_grant_idx').on(t.grantId)],
);
