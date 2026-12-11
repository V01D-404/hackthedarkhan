CREATE TABLE IF NOT EXISTS public.workspace_sessions (
  code_hash text PRIMARY KEY,
  session_id text NOT NULL REFERENCES public.sessions(id) ON DELETE CASCADE,
  host text NOT NULL,
  challenge text NOT NULL,
  expires_at timestamptz NOT NULL,
  token_hash text
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS workspace_sessions_token_uq ON public.workspace_sessions (token_hash);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS workspace_sessions_expiry_idx ON public.workspace_sessions (expires_at);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS workspace_sessions_session_idx ON public.workspace_sessions (session_id);
--> statement-breakpoint
ALTER TABLE public.workspace_sessions ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
REVOKE ALL ON public.workspace_sessions FROM PUBLIC;
--> statement-breakpoint
DO $$
DECLARE api_role text;
BEGIN
  FOREACH api_role IN ARRAY ARRAY['anon', 'authenticated', 'service_role'] LOOP
    IF EXISTS (SELECT FROM pg_roles WHERE rolname = api_role) THEN
      EXECUTE format('REVOKE ALL ON public.workspace_sessions FROM %I', api_role);
    END IF;
  END LOOP;
  IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'htd_runtime') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON public.workspace_sessions TO htd_runtime;
    IF NOT EXISTS (
      SELECT FROM pg_policies WHERE schemaname = 'public' AND tablename = 'workspace_sessions' AND policyname = 'htd_backend'
    ) THEN
      CREATE POLICY htd_backend ON public.workspace_sessions TO htd_runtime USING (true) WITH CHECK (true);
    END IF;
  END IF;
END $$;
