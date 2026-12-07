CREATE TABLE "organizations" (
	"id" text PRIMARY KEY NOT NULL,
	"slug" text NOT NULL,
	"name" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "organizations_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "scoped_role_grants" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"role" text NOT NULL,
	"organization_id" text,
	"event_id" text,
	"granted_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "scoped_grant_role_ck" CHECK (
    ("scoped_role_grants"."organization_id" is null and "scoped_role_grants"."event_id" is null and "scoped_role_grants"."role" = 'super_admin')
    or ("scoped_role_grants"."organization_id" is not null and "scoped_role_grants"."event_id" is null and "scoped_role_grants"."role" in ('admin','organizer','moderator','sponsor'))
    or ("scoped_role_grants"."organization_id" is null and "scoped_role_grants"."event_id" is not null and "scoped_role_grants"."role" in ('organizer','judge','mentor','participant','moderator','volunteer','sponsor'))
  )
);
--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "organization_id" text;--> statement-breakpoint
ALTER TABLE "scoped_role_grants" ADD CONSTRAINT "scoped_role_grants_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "scoped_role_grants" ADD CONSTRAINT "scoped_role_grants_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "scoped_role_grants" ADD CONSTRAINT "scoped_role_grants_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "scoped_role_grants" ADD CONSTRAINT "scoped_role_grants_granted_by_users_id_fk" FOREIGN KEY ("granted_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "scoped_grant_platform_uq" ON "scoped_role_grants" USING btree ("user_id","role") WHERE "scoped_role_grants"."organization_id" is null and "scoped_role_grants"."event_id" is null;--> statement-breakpoint
CREATE UNIQUE INDEX "scoped_grant_org_uq" ON "scoped_role_grants" USING btree ("organization_id","user_id","role") WHERE "scoped_role_grants"."organization_id" is not null;--> statement-breakpoint
CREATE UNIQUE INDEX "scoped_grant_event_uq" ON "scoped_role_grants" USING btree ("event_id","user_id","role") WHERE "scoped_role_grants"."event_id" is not null;--> statement-breakpoint
ALTER TABLE "events" ADD CONSTRAINT "events_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "events_organization_idx" ON "events" USING btree ("organization_id");
--> statement-breakpoint
INSERT INTO "organizations" (id, slug, name) VALUES ('hack-the-darkhan', 'hack-the-darkhan', 'HACK THE DARKHAN') ON CONFLICT (id) DO NOTHING;
--> statement-breakpoint
UPDATE "events" SET organization_id = 'hack-the-darkhan' WHERE id = 'htd-2027' AND organization_id IS NULL;
--> statement-breakpoint
DO $$
DECLARE tbl text;
DECLARE api_role text;
BEGIN
  FOREACH tbl IN ARRAY ARRAY['organizations', 'scoped_role_grants'] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', tbl);
    EXECUTE format('REVOKE ALL ON public.%I FROM PUBLIC', tbl);
    FOREACH api_role IN ARRAY ARRAY['anon', 'authenticated', 'service_role'] LOOP
      IF EXISTS (SELECT FROM pg_roles WHERE rolname = api_role) THEN
        EXECUTE format('REVOKE ALL ON public.%I FROM %I', tbl, api_role);
      END IF;
    END LOOP;
  END LOOP;
END $$;
