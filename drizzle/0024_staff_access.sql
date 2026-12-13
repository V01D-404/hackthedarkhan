CREATE TABLE os_staff_links(
 event_id text NOT NULL REFERENCES events(id),role text NOT NULL CHECK(role IN ('mentor','judge','organizer')),
 hash text NOT NULL UNIQUE,expires_at timestamptz NOT NULL,created_by text REFERENCES users(id) ON DELETE SET NULL,
 PRIMARY KEY(event_id,role));
--> statement-breakpoint
CREATE TABLE os_staff_roster(
 event_id text NOT NULL REFERENCES events(id),role text NOT NULL CHECK(role IN ('mentor','judge','organizer')),
 user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,approved_by text REFERENCES users(id) ON DELETE SET NULL,
 PRIMARY KEY(event_id,role,user_id));
--> statement-breakpoint
DO $$
DECLARE tbl text;
DECLARE r text;
BEGIN
 FOREACH tbl IN ARRAY ARRAY['os_staff_links','os_staff_roster'] LOOP
  EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY',tbl);
  EXECUTE format('REVOKE ALL ON public.%I FROM PUBLIC',tbl);
  FOREACH r IN ARRAY ARRAY['anon','authenticated','service_role'] LOOP
   IF EXISTS(SELECT FROM pg_roles WHERE rolname=r) THEN
    EXECUTE format('REVOKE ALL ON public.%I FROM %I',tbl,r);
   END IF;
  END LOOP;
 END LOOP;
END $$;
