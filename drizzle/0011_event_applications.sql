CREATE TABLE "os_applications" (
	"event_id" text NOT NULL,
	"user_id" text NOT NULL,
	"status" text DEFAULT 'submitted' NOT NULL,
	"revision" integer NOT NULL,
	"answers" jsonb NOT NULL,
	"questions" jsonb NOT NULL,
	"policy_version" text NOT NULL,
	"accepted_policy" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "os_applications_event_id_user_id_pk" PRIMARY KEY("event_id","user_id"),
	CONSTRAINT "os_app_status_ck" CHECK (status in ('submitted', 'accepted', 'waitlist', 'rejected', 'withdrawn'))
);
--> statement-breakpoint
CREATE TABLE "os_audit" (
	"id" text PRIMARY KEY NOT NULL,
	"actor_id" text,
	"action" text NOT NULL,
	"organization_id" text,
	"event_id" text,
	"subject" text NOT NULL,
	"role" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "os_forms" (
	"event_id" text PRIMARY KEY NOT NULL,
	"revision" integer NOT NULL,
	"questions" jsonb NOT NULL,
	"policy_version" text NOT NULL,
	"policy" text NOT NULL,
	"open" boolean DEFAULT false NOT NULL
);
--> statement-breakpoint
ALTER TABLE "os_applications" ADD CONSTRAINT "os_applications_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "os_applications" ADD CONSTRAINT "os_applications_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "os_audit" ADD CONSTRAINT "os_audit_actor_id_users_id_fk" FOREIGN KEY ("actor_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "os_audit" ADD CONSTRAINT "os_audit_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "os_audit" ADD CONSTRAINT "os_audit_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "os_forms" ADD CONSTRAINT "os_forms_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "os_app_event_status_idx" ON "os_applications" USING btree ("event_id","status");--> statement-breakpoint
CREATE INDEX "os_audit_event_idx" ON "os_audit" USING btree ("event_id","created_at");--> statement-breakpoint
CREATE INDEX "os_audit_org_idx" ON "os_audit" USING btree ("organization_id","created_at");
--> statement-breakpoint
DO $$
DECLARE tbl text;
DECLARE api_role text;
BEGIN
  FOREACH tbl IN ARRAY ARRAY['os_audit', 'os_forms', 'os_applications'] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', tbl);
    EXECUTE format('REVOKE ALL ON public.%I FROM PUBLIC', tbl);
    FOREACH api_role IN ARRAY ARRAY['anon', 'authenticated', 'service_role'] LOOP
      IF EXISTS (SELECT FROM pg_roles WHERE rolname = api_role) THEN
        EXECUTE format('REVOKE ALL ON public.%I FROM %I', tbl, api_role);
      END IF;
    END LOOP;
  END LOOP;
END $$;
