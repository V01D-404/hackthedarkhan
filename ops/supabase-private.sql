-- Run only on the dedicated HTD Supabase project after the Drizzle schema exists.
-- The runtime login should be a member of htd_runtime and should own no tables.
DO $$
BEGIN
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'htd_runtime') THEN
    CREATE ROLE htd_runtime NOLOGIN;
  END IF;
END $$;

GRANT USAGE ON SCHEMA public TO htd_runtime;
-- Only the application tables listed below (re-run after each migration): RLS on, public API roles revoked,
-- runtime role gets DML through a backend-only policy. Drizzle's own bookkeeping lives in schema "drizzle".
DO $$
DECLARE table_name text;
BEGIN
  FOREACH table_name IN ARRAY ARRAY[
    'ai_reviews', 'announcements', 'anonymous_event_intake', 'application_status_history', 'applications', 'audit_logs',
    'auth_tokens', 'awards', 'budget_lines', 'certificates', 'check_in_records',
    'consent_records', 'content_reports', 'data_requests', 'dismissed_suggestions', 'email_outbox',
    'enrollment_drafts', 'equipment', 'equipment_loans', 'event_policies', 'event_settings',
    'events', 'expenses', 'funding', 'incidents', 'invite_codes',
    'judge_assignments', 'judge_conflicts', 'judge_scores', 'matching_proposals', 'matching_responses',
    'matching_sessions', 'meal_distributions', 'merchandise_distributions', 'merchandise_inventory', 'notifications',
    'oauth_accounts', 'organizations', 'scoped_role_grants', 'os_audit', 'os_forms', 'os_applications', 'os_teams', 'os_team_members', 'os_team_invites', 'os_projects', 'os_tasks', 'os_submissions', 'os_rounds', 'os_assignments', 'os_mentors', 'os_mentor_slots', 'os_tickets', 'os_certificates',
    'os_staff_links','os_staff_roster','os_schools','os_mcp_tokens','os_judge_conflicts','os_judge_schools','os_tie_decisions','os_oauth_clients','os_oauth_grants','os_oauth_codes','os_oauth_tokens','os_mentor_intake','os_badges','os_briefings','os_requests','os_guidance','os_team_profiles','os_team_seekers','os_team_suggestions','os_team_suggestion_members','os_mentor_focus','os_stock','os_claims','os_hw_items','os_hw_reservations','os_printer_slots','os_printer_bookings','os_materials','os_category_changes','os_checklist','os_logos','os_chat_channels', 'os_chat_members', 'os_chat_messages', 'os_chat_attachments', 'os_chat_reactions', 'os_chat_reports', 'os_chat_mutes', 'os_chat_reads', 'os_chat_presence', 'os_notification_preferences', 'os_notice_deliveries', 'os_stage_items', 'os_status_incidents', 'os_status_history', 'participant_sensitive', 'participant_tickets', 'project_submissions', 'projects',
    'qa_posts', 'rate_limits', 'schedule_items', 'school_invitations', 'sessions',
    'sponsor_deliverables', 'sponsors', 'submission_assets', 'support_requests', 'team_invitations',
    'team_join_requests', 'team_memberships', 'teams', 'tracks', 'user_duties', 'user_profiles',
    'user_roles', 'users', 'venue_tables', 'workspace_sessions'
  ] LOOP
    EXECUTE format('REVOKE ALL ON public.%I FROM PUBLIC, anon, authenticated, service_role', table_name);
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', table_name);
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON public.%I TO htd_runtime', table_name);
    IF NOT EXISTS (SELECT FROM pg_policies WHERE schemaname = 'public' AND tablename = table_name AND policyname = 'htd_backend') THEN
      EXECUTE format('CREATE POLICY htd_backend ON public.%I TO htd_runtime USING (true) WITH CHECK (true)', table_name);
    END IF;
  END LOOP;
END $$;
REVOKE UPDATE, DELETE ON public.os_briefings, public.os_claims FROM htd_runtime;
REVOKE UPDATE, DELETE ON public.audit_logs, public.os_audit, public.os_submissions, public.os_status_history FROM htd_runtime;
REVOKE UPDATE, DELETE ON public.os_chat_attachments FROM htd_runtime;
-- Reservation, booking and category-change history is kept (status changes only, never deleted).
REVOKE DELETE ON public.os_hw_reservations, public.os_printer_bookings, public.os_category_changes FROM htd_runtime;
REVOKE ALL ON SEQUENCE public.os_chat_messages_id_seq FROM PUBLIC, anon, authenticated, service_role;
GRANT USAGE ON SEQUENCE public.os_chat_messages_id_seq TO htd_runtime;

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('project-evidence', 'project-evidence', false, 4194304, ARRAY['image/png','image/jpeg','image/webp','application/pdf'])
ON CONFLICT (id) DO NOTHING;
