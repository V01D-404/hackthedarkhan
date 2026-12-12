CREATE TABLE os_mentor_intake(
 event_id text NOT NULL REFERENCES events(id), user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 seat integer CHECK(seat BETWEEN 1 AND 20), full_roster boolean NOT NULL DEFAULT false,
 expertise jsonb NOT NULL, bio text NOT NULL CHECK(length(bio) BETWEEN 10 AND 500),
 policy_version text NOT NULL, adult_confirmed boolean NOT NULL DEFAULT false,
 created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(event_id,user_id), UNIQUE(event_id,seat),CHECK(seat IS NULL OR (adult_confirmed AND NOT full_roster))
);
--> statement-breakpoint
ALTER TABLE os_guidance ADD COLUMN manual boolean NOT NULL DEFAULT false;
--> statement-breakpoint
ALTER TABLE event_settings ADD COLUMN mentor_skill_order jsonb;
--> statement-breakpoint
ALTER TABLE os_mentor_intake ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
REVOKE ALL ON public.os_mentor_intake FROM PUBLIC;
--> statement-breakpoint
DO $$
DECLARE r text;
BEGIN
 FOREACH r IN ARRAY ARRAY['anon','authenticated','service_role'] LOOP
  IF EXISTS (SELECT FROM pg_roles WHERE rolname=r) THEN
   EXECUTE format('REVOKE ALL ON public.os_mentor_intake FROM %I', r);
  END IF;
 END LOOP;
END $$;
