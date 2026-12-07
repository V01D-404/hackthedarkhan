CREATE TABLE "os_mentor_slots" (
	"id" text PRIMARY KEY NOT NULL,
	"event_id" text NOT NULL,
	"mentor_id" text NOT NULL,
	"starts_at" timestamp with time zone NOT NULL,
	"ends_at" timestamp with time zone NOT NULL,
	"state" text DEFAULT 'available' NOT NULL,
	"team_id" text,
	"requested_by" text,
	"topic" text,
	"note" text,
	"feedback" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "os_slot_time_ck" CHECK ("os_mentor_slots"."ends_at" > "os_mentor_slots"."starts_at"),
	CONSTRAINT "os_slot_state_ck" CHECK (state in ('available', 'requested', 'confirmed', 'completed', 'cancelled'))
);
--> statement-breakpoint
CREATE TABLE "os_mentors" (
	"event_id" text NOT NULL,
	"mentor_id" text NOT NULL,
	"bio" text NOT NULL,
	"expertise" jsonb NOT NULL,
	CONSTRAINT "os_mentors_event_id_mentor_id_pk" PRIMARY KEY("event_id","mentor_id")
);
--> statement-breakpoint
ALTER TABLE "os_mentor_slots" ADD CONSTRAINT "os_mentor_slots_requested_by_users_id_fk" FOREIGN KEY ("requested_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "os_mentor_slots" ADD CONSTRAINT "os_mentor_slots_event_id_mentor_id_os_mentors_event_id_mentor_id_fk" FOREIGN KEY ("event_id","mentor_id") REFERENCES "public"."os_mentors"("event_id","mentor_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "os_mentor_slots" ADD CONSTRAINT "os_mentor_slots_event_id_team_id_os_teams_event_id_id_fk" FOREIGN KEY ("event_id","team_id") REFERENCES "public"."os_teams"("event_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "os_mentors" ADD CONSTRAINT "os_mentors_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "os_mentors" ADD CONSTRAINT "os_mentors_mentor_id_users_id_fk" FOREIGN KEY ("mentor_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "os_mentor_time_idx" ON "os_mentor_slots" USING btree ("mentor_id","starts_at");--> statement-breakpoint
CREATE INDEX "os_mentor_queue_idx" ON "os_mentor_slots" USING btree ("event_id","state","starts_at");
--> statement-breakpoint
DO $$
DECLARE tbl text;
DECLARE api_role text;
BEGIN
  FOREACH tbl IN ARRAY ARRAY['os_mentors', 'os_mentor_slots'] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', tbl);
    EXECUTE format('REVOKE ALL ON public.%I FROM PUBLIC', tbl);
    FOREACH api_role IN ARRAY ARRAY['anon', 'authenticated', 'service_role'] LOOP
      IF EXISTS (SELECT FROM pg_roles WHERE rolname = api_role) THEN
        EXECUTE format('REVOKE ALL ON public.%I FROM %I', tbl, api_role);
      END IF;
    END LOOP;
  END LOOP;
END $$;
