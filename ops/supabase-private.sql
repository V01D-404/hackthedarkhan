-- Run only on the dedicated HTD Supabase project after the Drizzle schema exists.
-- The runtime login should be a member of htd_runtime and should own no tables.
DO $$
BEGIN
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'htd_runtime') THEN
    CREATE ROLE htd_runtime NOLOGIN;
  END IF;
END $$;

GRANT USAGE ON SCHEMA public TO htd_runtime;
DO $$
DECLARE table_name text;
BEGIN
  FOREACH table_name IN ARRAY ARRAY[
    'announcements','application_status_history','applications','audit_logs','auth_tokens',
    'check_in_records','consent_records','dismissed_suggestions','email_outbox','enrollment_drafts','equipment',
    'equipment_loans','event_settings','events','judge_assignments','judge_conflicts','judge_scores',
    'meal_distributions','merchandise_distributions','merchandise_inventory','notifications',
    'oauth_accounts','participant_tickets','project_submissions','projects','rate_limits',
    'sessions','submission_assets','support_requests','team_invitations','team_memberships','teams','tracks',
    'user_profiles','user_roles','users'
  ] LOOP
    EXECUTE format('REVOKE ALL ON public.%I FROM PUBLIC, anon, authenticated, service_role', table_name);
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', table_name);
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON public.%I TO htd_runtime', table_name);
    IF NOT EXISTS (SELECT FROM pg_policies WHERE schemaname = 'public' AND tablename = table_name AND policyname = 'htd_backend') THEN
      EXECUTE format('CREATE POLICY htd_backend ON public.%I TO htd_runtime USING (true) WITH CHECK (true)', table_name);
    END IF;
  END LOOP;
END $$;
REVOKE UPDATE, DELETE ON public.audit_logs FROM htd_runtime;

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('project-evidence', 'project-evidence', false, 4194304, ARRAY['image/png','image/jpeg','image/webp','application/pdf'])
ON CONFLICT (id) DO NOTHING;
