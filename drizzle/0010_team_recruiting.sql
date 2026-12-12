ALTER TABLE public.teams
  ADD COLUMN IF NOT EXISTS recruiting boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS recruiting_skills jsonb NOT NULL DEFAULT '[]'::jsonb;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS public.team_join_requests (
  team_id text NOT NULL REFERENCES public.teams(id) ON DELETE CASCADE,
  application_id text NOT NULL REFERENCES public.applications(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','invited','declined','withdrawn')),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (team_id, application_id)
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS team_join_requests_application_idx ON public.team_join_requests(application_id);
--> statement-breakpoint
ALTER TABLE public.team_join_requests ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
REVOKE ALL ON public.team_join_requests FROM PUBLIC;
--> statement-breakpoint
DO $$
DECLARE api_role text;
BEGIN
  FOREACH api_role IN ARRAY ARRAY['anon', 'authenticated', 'service_role'] LOOP
    IF EXISTS (SELECT FROM pg_roles WHERE rolname = api_role) THEN
      EXECUTE format('REVOKE ALL ON public.team_join_requests FROM %I', api_role);
    END IF;
  END LOOP;
  IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'htd_runtime') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON public.team_join_requests TO htd_runtime;
    IF NOT EXISTS (
      SELECT FROM pg_policies WHERE schemaname = 'public' AND tablename = 'team_join_requests' AND policyname = 'htd_backend'
    ) THEN
      CREATE POLICY htd_backend ON public.team_join_requests TO htd_runtime USING (true) WITH CHECK (true);
    END IF;
  END IF;
END $$;
