CREATE TABLE IF NOT EXISTS public.anonymous_event_intake (
  code_hash text PRIMARY KEY CHECK (code_hash ~ '^[0-9a-f]{64}$'),
  track_id text NOT NULL REFERENCES public.tracks(id),
  team_size smallint NOT NULL CHECK (team_size BETWEEN 1 AND 4),
  skills jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(skills) = 'array' AND jsonb_array_length(skills) <= 4),
  created_at timestamptz NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS anonymous_event_intake_created_idx ON public.anonymous_event_intake(created_at);
--> statement-breakpoint
ALTER TABLE public.anonymous_event_intake ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
REVOKE ALL ON public.anonymous_event_intake FROM PUBLIC;
--> statement-breakpoint
DO $$
DECLARE api_role text;
BEGIN
  FOREACH api_role IN ARRAY ARRAY['anon', 'authenticated', 'service_role'] LOOP
    IF EXISTS (SELECT FROM pg_roles WHERE rolname=api_role) THEN
      EXECUTE format('REVOKE ALL ON public.anonymous_event_intake FROM %I', api_role);
    END IF;
  END LOOP;
  IF EXISTS (SELECT FROM pg_roles WHERE rolname='htd_runtime') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON public.anonymous_event_intake TO htd_runtime;
    IF NOT EXISTS (SELECT FROM pg_policies WHERE schemaname='public' AND tablename='anonymous_event_intake' AND policyname='htd_backend') THEN
      CREATE POLICY htd_backend ON public.anonymous_event_intake TO htd_runtime USING (true) WITH CHECK (true);
    END IF;
  END IF;
END $$;
