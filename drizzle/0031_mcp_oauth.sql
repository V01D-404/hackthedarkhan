-- MCP authorization (OAuth 2.1 + PKCE, RFC 7591/8707/9728/7009) for the staff MCP endpoint. Additive only.
-- Codes, client secrets and tokens are stored as SHA-256 hashes; the raw values are never persisted.
CREATE TABLE IF NOT EXISTS os_oauth_clients(
 id text PRIMARY KEY CHECK (id ~ '^htdc_[A-Za-z0-9_-]{22}$'),
 name text NOT NULL CHECK (length(name) BETWEEN 1 AND 80),
 redirect_uris jsonb NOT NULL CHECK (jsonb_typeof(redirect_uris) = 'array' AND jsonb_array_length(redirect_uris) BETWEEN 1 AND 5),
 auth_method text NOT NULL DEFAULT 'none' CHECK (auth_method IN ('none', 'client_secret_post', 'client_secret_basic')),
 secret_hash text CHECK (secret_hash IS NULL OR secret_hash ~ '^[0-9a-f]{64}$'),
 created_at timestamptz NOT NULL DEFAULT now(),
 last_used_at timestamptz,
 expires_at timestamptz NOT NULL,
 CONSTRAINT os_oauth_client_secret CHECK ((auth_method = 'none') = (secret_hash IS NULL)));
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS os_oauth_clients_expiry_idx ON os_oauth_clients(expires_at);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS os_oauth_grants(
 id text PRIMARY KEY,
 event_id text NOT NULL REFERENCES events(id),
 client_id text NOT NULL REFERENCES os_oauth_clients(id) ON DELETE CASCADE,
 user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 scope text NOT NULL CHECK (scope = 'htd.staff.read'),
 resource text NOT NULL CHECK (length(resource) BETWEEN 8 AND 300),
 created_at timestamptz NOT NULL DEFAULT now(),
 last_used_at timestamptz,
 expires_at timestamptz NOT NULL,
 revoked_at timestamptz,
 revoke_reason text CHECK (revoke_reason IN ('user', 'client', 'refresh_reuse', 'code_reuse')),
 CONSTRAINT os_oauth_grant_revoked CHECK ((revoked_at IS NULL) = (revoke_reason IS NULL)));
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS os_oauth_grants_user_idx ON os_oauth_grants(user_id, created_at);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS os_oauth_grants_client_idx ON os_oauth_grants(client_id);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS os_oauth_codes(
 id text PRIMARY KEY,
 client_id text NOT NULL REFERENCES os_oauth_clients(id) ON DELETE CASCADE,
 user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 session_id text NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
 request_hash text NOT NULL UNIQUE CHECK (request_hash ~ '^[0-9a-f]{64}$'),
 code_hash text UNIQUE CHECK (code_hash IS NULL OR code_hash ~ '^[0-9a-f]{64}$'),
 redirect_uri text NOT NULL CHECK (length(redirect_uri) BETWEEN 8 AND 500),
 state text CHECK (state IS NULL OR length(state) <= 500),
 code_challenge text NOT NULL CHECK (code_challenge ~ '^[A-Za-z0-9_-]{43}$'),
 scope text NOT NULL CHECK (scope = 'htd.staff.read'),
 resource text NOT NULL CHECK (length(resource) BETWEEN 8 AND 300),
 created_at timestamptz NOT NULL DEFAULT now(),
 expires_at timestamptz NOT NULL,
 decided_at timestamptz,
 used_at timestamptz,
 grant_id text REFERENCES os_oauth_grants(id) ON DELETE SET NULL,
 CONSTRAINT os_oauth_code_after_decision CHECK (code_hash IS NULL OR decided_at IS NOT NULL));
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS os_oauth_codes_client_idx ON os_oauth_codes(client_id);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS os_oauth_codes_expiry_idx ON os_oauth_codes(expires_at);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS os_oauth_tokens(
 id text PRIMARY KEY,
 grant_id text NOT NULL REFERENCES os_oauth_grants(id) ON DELETE CASCADE,
 kind text NOT NULL CHECK (kind IN ('access', 'refresh')),
 hash text NOT NULL UNIQUE CHECK (hash ~ '^[0-9a-f]{64}$'),
 created_at timestamptz NOT NULL DEFAULT now(),
 expires_at timestamptz NOT NULL,
 used_at timestamptz,
 revoked_at timestamptz);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS os_oauth_tokens_grant_idx ON os_oauth_tokens(grant_id);
--> statement-breakpoint
DO $$
DECLARE tbl text;
DECLARE r text;
BEGIN
 FOREACH tbl IN ARRAY ARRAY['os_oauth_clients','os_oauth_grants','os_oauth_codes','os_oauth_tokens'] LOOP
  EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', tbl);
  EXECUTE format('REVOKE ALL ON public.%I FROM PUBLIC', tbl);
  FOREACH r IN ARRAY ARRAY['anon','authenticated','service_role'] LOOP
   IF EXISTS(SELECT FROM pg_roles WHERE rolname = r) THEN
    EXECUTE format('REVOKE ALL ON public.%I FROM %I', tbl, r);
   END IF;
  END LOOP;
 END LOOP;
END $$;
