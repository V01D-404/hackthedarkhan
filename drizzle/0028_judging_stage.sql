-- HTD V2 judging and live stage leaderboard (work package `judging`). Additive and backward-compatible only:
-- no drops, renames or deletes. The server enforces every rule first; the trigger below is a second line of defence.
--
-- Rounds created before this migration keep the 0–10 per-criterion scale ('ten'). New DARKHAN rounds store
-- rubric points directly (0..weight, 'points'), so a judge enters 0–20 / 0–25 / 0–15 / 0–25 / 0–15.
ALTER TABLE os_rounds ADD COLUMN score_scale text NOT NULL DEFAULT 'ten';
--> statement-breakpoint
ALTER TABLE os_rounds ADD CONSTRAINT os_rounds_score_scale_ck CHECK (score_scale IN ('ten', 'points'));
--> statement-breakpoint
-- Declared or recorded conflicts of interest between a judge and a team (official §10: mentored team, family,
-- financial, organisation, school, other). A conflict excludes the judge from every round for that team.
CREATE TABLE IF NOT EXISTS os_judge_conflicts(
 id text PRIMARY KEY,
 event_id text NOT NULL REFERENCES events(id),
 judge_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 team_id text NOT NULL,
 category text NOT NULL CHECK (category IN ('mentored', 'family', 'financial', 'organisation', 'school', 'other')),
 note text NOT NULL DEFAULT '' CHECK (length(note) <= 500),
 recorded_by text REFERENCES users(id) ON DELETE SET NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 FOREIGN KEY (event_id, team_id) REFERENCES os_teams(event_id, id) ON DELETE CASCADE);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS os_judge_conflicts_uq ON os_judge_conflicts(event_id, judge_id, team_id);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS os_judge_conflicts_team_idx ON os_judge_conflicts(event_id, team_id);
--> statement-breakpoint
-- Private school affiliation of a judge, recorded by organizers only to detect same-school conflicts.
-- Never shown to judges, teams, sponsors or the public.
CREATE TABLE IF NOT EXISTS os_judge_schools(
 event_id text NOT NULL REFERENCES events(id),
 judge_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 school_key text NOT NULL CHECK (length(school_key) BETWEEN 2 AND 80),
 recorded_by text REFERENCES users(id) ON DELETE SET NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY (event_id, judge_id));
--> statement-breakpoint
-- Reasoned decision for an exact tie that survives both rubric tie-breaks (official §11.1).
CREATE TABLE IF NOT EXISTS os_tie_decisions(
 id text PRIMARY KEY,
 event_id text NOT NULL REFERENCES events(id),
 round_id text NOT NULL REFERENCES os_rounds(id),
 group_key text NOT NULL CHECK (length(group_key) BETWEEN 3 AND 4200),
 ordered jsonb NOT NULL CHECK (jsonb_typeof(ordered) = 'array' AND jsonb_array_length(ordered) BETWEEN 2 AND 40),
 reason text NOT NULL CHECK (length(reason) BETWEEN 10 AND 1000),
 decided_by text REFERENCES users(id) ON DELETE SET NULL,
 created_at timestamptz NOT NULL DEFAULT now());
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS os_tie_decisions_uq ON os_tie_decisions(round_id, group_key);
--> statement-breakpoint
-- DARKHAN evaluations: a confirmed (locked) score is immutable, and nothing in a published round changes.
-- The audited organizer correction clears locked_at in the same statement, which this rule allows.
CREATE OR REPLACE FUNCTION htd_darkhan_evaluation_rules() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE r os_rounds%ROWTYPE;
BEGIN
  SELECT * INTO r FROM os_rounds WHERE id = OLD.round_id;
  IF r.event_id IS DISTINCT FROM 'darkhan-os-2027' THEN RETURN NEW; END IF;
  IF r.state = 'published' THEN
    RAISE EXCEPTION 'htd_rule: round_published' USING ERRCODE = '23514';
  END IF;
  IF OLD.locked_at IS NOT NULL AND NEW.locked_at IS NOT NULL
     AND (NEW.values IS DISTINCT FROM OLD.values OR NEW.note IS DISTINCT FROM OLD.note OR NEW.recusal IS DISTINCT FROM OLD.recusal) THEN
    RAISE EXCEPTION 'htd_rule: evaluation_locked' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END $$;
--> statement-breakpoint
DROP TRIGGER IF EXISTS htd_darkhan_evaluation_rules ON os_assignments;
--> statement-breakpoint
CREATE TRIGGER htd_darkhan_evaluation_rules BEFORE UPDATE ON os_assignments
 FOR EACH ROW EXECUTE FUNCTION htd_darkhan_evaluation_rules();
--> statement-breakpoint
DO $$
DECLARE tbl text;
DECLARE r text;
BEGIN
 FOREACH tbl IN ARRAY ARRAY['os_judge_conflicts','os_judge_schools','os_tie_decisions'] LOOP
  EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', tbl);
  EXECUTE format('REVOKE ALL ON public.%I FROM PUBLIC', tbl);
  FOREACH r IN ARRAY ARRAY['anon','authenticated','service_role'] LOOP
   IF EXISTS(SELECT FROM pg_roles WHERE rolname = r) THEN
    EXECUTE format('REVOKE ALL ON public.%I FROM %I', tbl, r);
   END IF;
  END LOOP;
 END LOOP;
END $$;
