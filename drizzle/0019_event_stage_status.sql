CREATE TABLE "os_stage_items" (
	"id" text PRIMARY KEY NOT NULL,
	"event_id" text NOT NULL,
	"kind" text NOT NULL,
	"title" text NOT NULL,
	"detail" text NOT NULL,
	"starts_at" timestamp with time zone,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"state" text NOT NULL,
	CONSTRAINT "os_stage_kind_ck" CHECK (kind in ('presentation', 'announcement')),
	CONSTRAINT "os_stage_state_ck" CHECK (state in ('draft', 'scheduled', 'live', 'complete', 'hidden'))
);
--> statement-breakpoint
CREATE TABLE "os_status_history" (
	"id" text PRIMARY KEY NOT NULL,
	"incident_id" text NOT NULL,
	"state" text NOT NULL,
	"update" text NOT NULL,
	"published" boolean NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "os_status_history_state_ck" CHECK (state in ('investigating', 'identified', 'monitoring', 'resolved'))
);
--> statement-breakpoint
CREATE TABLE "os_status_incidents" (
	"id" text PRIMARY KEY NOT NULL,
	"component" text NOT NULL,
	"title" text NOT NULL,
	"state" text NOT NULL,
	"published_at" timestamp with time zone,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "os_status_component_ck" CHECK (component in ('workspace', 'enrollment', 'chat', 'notifications')),
	CONSTRAINT "os_status_state_ck" CHECK (state in ('investigating', 'identified', 'monitoring', 'resolved'))
);
--> statement-breakpoint
ALTER TABLE "os_stage_items" ADD CONSTRAINT "os_stage_items_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "os_status_history" ADD CONSTRAINT "os_status_history_incident_id_os_status_incidents_id_fk" FOREIGN KEY ("incident_id") REFERENCES "public"."os_status_incidents"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "os_stage_event_idx" ON "os_stage_items" USING btree ("event_id","state","starts_at");--> statement-breakpoint
CREATE UNIQUE INDEX "os_stage_live_one_uq" ON "os_stage_items" USING btree ("event_id") WHERE "os_stage_items"."state" = 'live' and "os_stage_items"."kind" = 'presentation';--> statement-breakpoint
CREATE INDEX "os_status_history_incident_idx" ON "os_status_history" USING btree ("incident_id","created_at");--> statement-breakpoint
CREATE INDEX "os_public_incident_idx" ON "os_status_incidents" USING btree ("published_at","updated_at");
--> statement-breakpoint
DO $$
DECLARE tbl text;
DECLARE api_role text;
BEGIN
  FOREACH tbl IN ARRAY ARRAY['os_stage_items', 'os_status_incidents', 'os_status_history'] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', tbl);
    EXECUTE format('REVOKE ALL ON public.%I FROM PUBLIC', tbl);
    FOREACH api_role IN ARRAY ARRAY['anon', 'authenticated', 'service_role'] LOOP
      IF EXISTS (SELECT FROM pg_roles WHERE rolname = api_role) THEN
        EXECUTE format('REVOKE ALL ON public.%I FROM %I', tbl, api_role);
      END IF;
    END LOOP;
  END LOOP;
END $$;
