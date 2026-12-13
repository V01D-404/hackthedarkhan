INSERT INTO events(id,slug,name,organization_id) VALUES ('darkhan-os-2027','darkhan-os-2027','HACK THE DARKHAN 2027','hack-the-darkhan');
--> statement-breakpoint
INSERT INTO event_settings(event_id,lifecycle,capacity,max_team_size) VALUES ('darkhan-os-2027','CONCEPT',150,4);
--> statement-breakpoint
ALTER TABLE event_settings ADD COLUMN school_limit integer CHECK (school_limit BETWEEN 1 AND 150),
 ADD COLUMN last_application integer NOT NULL DEFAULT 0, ADD COLUMN last_booth integer NOT NULL DEFAULT 0,
 ADD CONSTRAINT darkhan_capacity CHECK(event_id <> 'darkhan-os-2027' OR capacity=150);
--> statement-breakpoint
ALTER TABLE os_applications ADD COLUMN queue_no integer CHECK(queue_no>0), ADD COLUMN adult boolean,
 ADD COLUMN verified_at timestamptz, ADD CONSTRAINT os_verified CHECK(event_id <> 'darkhan-os-2027' OR
 (queue_no IS NOT NULL AND adult IS NOT NULL AND (status <> 'accepted' OR verified_at IS NOT NULL))),
 ADD UNIQUE(event_id,queue_no);
--> statement-breakpoint
ALTER TABLE os_teams ADD COLUMN skill text;
--> statement-breakpoint
ALTER TABLE os_projects ADD COLUMN booth integer CHECK(booth>0), ADD UNIQUE(event_id,booth);
--> statement-breakpoint
CREATE TABLE os_requests(id text PRIMARY KEY, event_id text NOT NULL, team_id text NOT NULL,
 user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 UNIQUE(event_id,team_id,user_id), FOREIGN KEY(event_id,team_id) REFERENCES os_teams(event_id,id) ON DELETE CASCADE);
--> statement-breakpoint
CREATE TABLE os_guidance(team_id text PRIMARY KEY,event_id text NOT NULL,mentor_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 note text NOT NULL DEFAULT '', FOREIGN KEY(event_id,team_id) REFERENCES os_teams(event_id,id) ON DELETE CASCADE);
--> statement-breakpoint
CREATE TABLE os_stock(event_id text NOT NULL REFERENCES events(id),kind text NOT NULL CHECK(kind IN ('arduino','printer')),
 total integer NOT NULL CHECK(total BETWEEN 0 AND 150), PRIMARY KEY(event_id,kind));
--> statement-breakpoint
CREATE TABLE os_claims(event_id text NOT NULL,kind text NOT NULL,team_id text NOT NULL,created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(event_id,kind,team_id), FOREIGN KEY(event_id,kind) REFERENCES os_stock(event_id,kind),
 FOREIGN KEY(event_id,team_id) REFERENCES os_teams(event_id,id));
--> statement-breakpoint
CREATE TABLE os_checklist(id text PRIMARY KEY,event_id text NOT NULL REFERENCES events(id),title text NOT NULL,done boolean NOT NULL DEFAULT false);
--> statement-breakpoint
CREATE TABLE os_logos(image bytea NOT NULL CHECK(octet_length(image) BETWEEN 1 AND 524288),asset text NOT NULL,event_id text NOT NULL REFERENCES events(id),details jsonb NOT NULL,PRIMARY KEY(event_id,asset));
--> statement-breakpoint
CREATE TABLE os_badges(event_id text NOT NULL REFERENCES events(id),user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 discord text CHECK(length(discord)<=32), print_name text NOT NULL CHECK(length(print_name) BETWEEN 2 AND 80),size text CHECK(size IN ('XS','S','M','L','XL','XXL','Шаардлагагүй')),
 sponsor_email boolean NOT NULL DEFAULT false, PRIMARY KEY(event_id,user_id));
--> statement-breakpoint
CREATE TABLE os_briefings(id text PRIMARY KEY,event_id text NOT NULL REFERENCES events(id),body text NOT NULL CHECK(length(body) BETWEEN 1 AND 1000),
 created_at timestamptz NOT NULL DEFAULT now(), UNIQUE(event_id,body));
--> statement-breakpoint
DO $$
DECLARE tbl text;
DECLARE api_role text;
BEGIN
  FOREACH tbl IN ARRAY ARRAY['os_badges','os_briefings','os_requests','os_guidance','os_stock','os_claims','os_checklist','os_logos'] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', tbl);
    EXECUTE format('REVOKE ALL ON public.%I FROM PUBLIC', tbl);
    FOREACH api_role IN ARRAY ARRAY['anon', 'authenticated', 'service_role'] LOOP
      IF EXISTS (SELECT FROM pg_roles WHERE rolname = api_role) THEN
        EXECUTE format('REVOKE ALL ON public.%I FROM %I', tbl, api_role);
      END IF;
    END LOOP;
  END LOOP;
END $$;
