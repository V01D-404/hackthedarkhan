-- Teams + mentors work package. Additive and backward-compatible only: new tables, one new trigger, no drops.
-- Server code enforces every rule first (under the event_settings row lock); constraints and triggers are a second line.
-- Team discovery profile: wanted skills, planned category and an organizer "no automatic mentor" hold.
CREATE TABLE IF NOT EXISTS os_team_profiles(
 event_id text NOT NULL,
 team_id text NOT NULL,
 wanted jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(wanted) = 'array' AND jsonb_array_length(wanted) <= 6),
 category text CHECK (category IN ('digital', 'engineering', 'open')),
 mentor_hold boolean NOT NULL DEFAULT false,
 updated_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(event_id, team_id),
 FOREIGN KEY(event_id, team_id) REFERENCES os_teams(event_id, id) ON DELETE CASCADE);
--> statement-breakpoint
-- Explicit opt-in/opt-out of solo students for team discovery. Without a row the application plan decides.
CREATE TABLE IF NOT EXISTS os_team_seekers(
 event_id text NOT NULL,
 user_id text NOT NULL,
 visible boolean NOT NULL,
 updated_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(event_id, user_id),
 FOREIGN KEY(event_id, user_id) REFERENCES os_applications(event_id, user_id) ON DELETE CASCADE);
--> statement-breakpoint
-- Organizer-suggested teams (official rules §3.3): formed only after every member accepts.
CREATE TABLE IF NOT EXISTS os_team_suggestions(
 id text PRIMARY KEY,
 event_id text NOT NULL REFERENCES events(id),
 name text NOT NULL CHECK (length(name) BETWEEN 2 AND 80),
 category text CHECK (category IN ('digital', 'engineering', 'open')),
 state text NOT NULL DEFAULT 'pending' CHECK (state IN ('pending', 'formed', 'cancelled')),
 reason text CHECK (reason IS NULL OR length(reason) <= 40),
 team_id text,
 created_by text REFERENCES users(id) ON DELETE SET NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 decided_at timestamptz);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS os_team_suggestions_event_idx ON os_team_suggestions(event_id, state, created_at);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS os_team_suggestion_members(
 suggestion_id text NOT NULL REFERENCES os_team_suggestions(id) ON DELETE CASCADE,
 user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 position integer NOT NULL CHECK (position BETWEEN 0 AND 3),
 answer text NOT NULL DEFAULT 'pending' CHECK (answer IN ('pending', 'accepted', 'declined')),
 answered_at timestamptz,
 PRIMARY KEY(suggestion_id, user_id),
 UNIQUE(suggestion_id, position));
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS os_team_suggestion_members_user_idx ON os_team_suggestion_members(user_id);
--> statement-breakpoint
-- Mentor focus categories used by the automatic mentor assignment (skills stay in os_mentors.expertise).
CREATE TABLE IF NOT EXISTS os_mentor_focus(
 event_id text NOT NULL REFERENCES events(id),
 mentor_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 categories jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(categories) = 'array' AND jsonb_array_length(categories) <= 3),
 PRIMARY KEY(event_id, mentor_id));
--> statement-breakpoint
-- Fixed HTD 2027 rule: at most 20 distinct mentors hold team assignments (seats are already 1–20 in os_mentor_intake).
CREATE OR REPLACE FUNCTION htd_darkhan_mentor_pool() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE n integer;
BEGIN
  IF NEW.event_id <> 'darkhan-os-2027' THEN RETURN NEW; END IF;
  PERFORM 1 FROM event_settings WHERE event_id = NEW.event_id FOR UPDATE;
  SELECT count(DISTINCT mentor_id) INTO n FROM os_guidance
   WHERE event_id = NEW.event_id AND team_id <> NEW.team_id AND mentor_id <> NEW.mentor_id;
  IF n >= 20 THEN RAISE EXCEPTION 'htd_rule: mentor_pool' USING ERRCODE = 'check_violation'; END IF;
  RETURN NEW;
END $$;
--> statement-breakpoint
DROP TRIGGER IF EXISTS htd_darkhan_mentor_pool ON os_guidance;
--> statement-breakpoint
CREATE TRIGGER htd_darkhan_mentor_pool BEFORE INSERT OR UPDATE OF mentor_id ON os_guidance
 FOR EACH ROW EXECUTE FUNCTION htd_darkhan_mentor_pool();
--> statement-breakpoint
DO $$
DECLARE tbl text;
DECLARE r text;
BEGIN
 FOREACH tbl IN ARRAY ARRAY['os_team_profiles','os_team_seekers','os_team_suggestions','os_team_suggestion_members','os_mentor_focus'] LOOP
  EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', tbl);
  EXECUTE format('REVOKE ALL ON public.%I FROM PUBLIC', tbl);
  FOREACH r IN ARRAY ARRAY['anon','authenticated','service_role'] LOOP
   IF EXISTS(SELECT FROM pg_roles WHERE rolname = r) THEN
    EXECUTE format('REVOKE ALL ON public.%I FROM %I', tbl, r);
   END IF;
  END LOOP;
 END LOOP;
END $$;
