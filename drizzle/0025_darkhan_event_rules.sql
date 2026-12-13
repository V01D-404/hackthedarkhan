-- HTD V2 fixed event rules. Additive only: no drops, renames or deletes.
-- Server code enforces every rule first; these constraints and triggers are a second line of defence.
ALTER TABLE event_settings ADD COLUMN team_limit integer CHECK (team_limit BETWEEN 1 AND 150);
--> statement-breakpoint
UPDATE event_settings SET school_limit = LEAST(COALESCE(school_limit, 8), 8), team_limit = LEAST(COALESCE(team_limit, 40), 40)
 WHERE event_id = 'darkhan-os-2027';
--> statement-breakpoint
ALTER TABLE event_settings ADD CONSTRAINT darkhan_fixed_limits CHECK (event_id <> 'darkhan-os-2027'
 OR (capacity = 150 AND max_team_size BETWEEN 1 AND 4 AND school_limit BETWEEN 1 AND 8 AND team_limit BETWEEN 1 AND 40));
--> statement-breakpoint
-- Approved eligible local general-education schools. The application school must match one entry.
CREATE TABLE os_schools(
 event_id text NOT NULL REFERENCES events(id),
 key text NOT NULL CHECK (length(key) BETWEEN 2 AND 80),
 name text NOT NULL CHECK (length(name) BETWEEN 2 AND 80),
 created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(event_id, key));
--> statement-breakpoint
ALTER TABLE os_applications ADD COLUMN school_key text
 GENERATED ALWAYS AS (lower(regexp_replace(btrim(answers->>'school'), '\s+', ' ', 'g'))) STORED;
--> statement-breakpoint
CREATE INDEX os_app_school_idx ON os_applications(event_id, school_key, status);
--> statement-breakpoint
-- Builders are under-18 school students only. Existing rows are not rewritten; new writes are checked.
ALTER TABLE os_applications ADD CONSTRAINT darkhan_minor_builder
 CHECK (event_id <> 'darkhan-os-2027' OR status <> 'accepted' OR adult = false) NOT VALID;
--> statement-breakpoint
ALTER TABLE os_tickets ADD COLUMN checked_out_at timestamptz,
 ADD COLUMN checked_out_by text REFERENCES users(id) ON DELETE SET NULL,
 ADD CONSTRAINT os_ticket_out_after_in CHECK (checked_out_at IS NULL OR checked_in_at IS NOT NULL);
--> statement-breakpoint
ALTER TABLE os_projects ADD COLUMN category text CHECK (category IN ('digital', 'engineering', 'open'));
--> statement-breakpoint
ALTER TABLE os_rounds ADD COLUMN stage text NOT NULL DEFAULT 'expo' CHECK (stage IN ('expo', 'final')),
 ADD COLUMN awards jsonb;
--> statement-breakpoint
-- Hashed, expiring, read-only MCP access tokens for staff aggregate tools. The token itself is never stored.
CREATE TABLE os_mcp_tokens(
 id text PRIMARY KEY,
 event_id text NOT NULL REFERENCES events(id),
 user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 hash text NOT NULL UNIQUE,
 label text NOT NULL CHECK (length(label) BETWEEN 1 AND 60),
 created_at timestamptz NOT NULL DEFAULT now(),
 expires_at timestamptz NOT NULL,
 last_used_at timestamptz,
 revoked_at timestamptz);
--> statement-breakpoint
CREATE INDEX os_mcp_tokens_user_idx ON os_mcp_tokens(user_id);
--> statement-breakpoint
CREATE OR REPLACE FUNCTION htd_darkhan_rules() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE cfg event_settings%ROWTYPE;
DECLARE n integer;
BEGIN
  IF NEW.event_id <> 'darkhan-os-2027' THEN RETURN NEW; END IF;
  -- Serialise with the application code, which holds the same row lock.
  SELECT * INTO cfg FROM event_settings WHERE event_id = NEW.event_id FOR UPDATE;
  IF TG_TABLE_NAME = 'os_applications' THEN
    IF NEW.status = 'accepted' AND (TG_OP = 'INSERT' OR OLD.status IS DISTINCT FROM 'accepted') THEN
      SELECT count(*) INTO n FROM os_applications WHERE event_id = NEW.event_id AND status = 'accepted' AND user_id <> NEW.user_id;
      IF n >= cfg.capacity THEN RAISE EXCEPTION 'htd_rule: capacity_full' USING ERRCODE = 'check_violation'; END IF;
      SELECT count(*) INTO n FROM os_applications WHERE event_id = NEW.event_id AND status = 'accepted'
        AND school_key = lower(regexp_replace(btrim(NEW.answers->>'school'), '\s+', ' ', 'g')) AND user_id <> NEW.user_id;
      IF n >= COALESCE(cfg.school_limit, 8) THEN RAISE EXCEPTION 'htd_rule: school_limit' USING ERRCODE = 'check_violation'; END IF;
    END IF;
  ELSIF TG_TABLE_NAME = 'os_teams' THEN
    SELECT count(*) INTO n FROM os_teams WHERE event_id = NEW.event_id AND captain_id IS NOT NULL;
    IF n >= COALESCE(cfg.team_limit, 40) THEN RAISE EXCEPTION 'htd_rule: team_limit' USING ERRCODE = 'check_violation'; END IF;
  ELSIF TG_TABLE_NAME = 'os_team_members' THEN
    SELECT count(*) INTO n FROM os_team_members WHERE event_id = NEW.event_id AND team_id = NEW.team_id;
    IF n >= cfg.max_team_size THEN RAISE EXCEPTION 'htd_rule: team_full' USING ERRCODE = 'check_violation'; END IF;
  ELSIF TG_TABLE_NAME = 'os_guidance' THEN
    SELECT count(*) INTO n FROM os_guidance WHERE event_id = NEW.event_id AND mentor_id = NEW.mentor_id AND team_id <> NEW.team_id;
    IF n >= 2 THEN RAISE EXCEPTION 'htd_rule: mentor_limit' USING ERRCODE = 'check_violation'; END IF;
  END IF;
  RETURN NEW;
END $$;
--> statement-breakpoint
CREATE TRIGGER htd_darkhan_application_rules BEFORE INSERT OR UPDATE OF status ON os_applications
 FOR EACH ROW EXECUTE FUNCTION htd_darkhan_rules();
--> statement-breakpoint
CREATE TRIGGER htd_darkhan_team_rules BEFORE INSERT ON os_teams FOR EACH ROW EXECUTE FUNCTION htd_darkhan_rules();
--> statement-breakpoint
CREATE TRIGGER htd_darkhan_member_rules BEFORE INSERT ON os_team_members FOR EACH ROW EXECUTE FUNCTION htd_darkhan_rules();
--> statement-breakpoint
CREATE TRIGGER htd_darkhan_mentor_rules BEFORE INSERT OR UPDATE OF mentor_id ON os_guidance FOR EACH ROW EXECUTE FUNCTION htd_darkhan_rules();
--> statement-breakpoint
DO $$
DECLARE tbl text;
DECLARE r text;
BEGIN
 FOREACH tbl IN ARRAY ARRAY['os_schools','os_mcp_tokens'] LOOP
  EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', tbl);
  EXECUTE format('REVOKE ALL ON public.%I FROM PUBLIC', tbl);
  FOREACH r IN ARRAY ARRAY['anon','authenticated','service_role'] LOOP
   IF EXISTS(SELECT FROM pg_roles WHERE rolname = r) THEN
    EXECUTE format('REVOKE ALL ON public.%I FROM %I', tbl, r);
   END IF;
  END LOOP;
 END LOOP;
END $$;
