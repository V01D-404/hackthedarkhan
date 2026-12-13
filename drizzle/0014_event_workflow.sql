CREATE TABLE "os_projects" (
	"id" text PRIMARY KEY NOT NULL,
	"event_id" text NOT NULL,
	"team_id" text NOT NULL,
	"title" text NOT NULL,
	"summary" text NOT NULL,
	"revision" integer DEFAULT 0 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "os_submissions" (
	"id" text PRIMARY KEY NOT NULL,
	"project_id" text NOT NULL,
	"revision" integer NOT NULL,
	"snapshot" jsonb NOT NULL,
	"submitted_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "os_tasks" (
	"id" text PRIMARY KEY NOT NULL,
	"project_id" text NOT NULL,
	"title" text NOT NULL,
	"kind" text NOT NULL,
	"complete" boolean NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "os_task_kind_ck" CHECK (kind in ('task', 'milestone'))
);
--> statement-breakpoint
CREATE TABLE "os_team_invites" (
	"id" text PRIMARY KEY NOT NULL,
	"event_id" text NOT NULL,
	"team_id" text NOT NULL,
	"user_id" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"state" text DEFAULT 'pending' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "os_team_invite_state_ck" CHECK (state in ('pending', 'accepted', 'declined'))
);
--> statement-breakpoint
CREATE TABLE "os_team_members" (
	"event_id" text NOT NULL,
	"team_id" text NOT NULL,
	"user_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "os_team_members_event_id_user_id_pk" PRIMARY KEY("event_id","user_id")
);
--> statement-breakpoint
CREATE TABLE "os_teams" (
	"id" text PRIMARY KEY NOT NULL,
	"event_id" text NOT NULL,
	"name" text NOT NULL,
	"recruiting" boolean NOT NULL,
	"captain_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX "os_team_event_id_uq" ON "os_teams" USING btree ("event_id","id");--> statement-breakpoint
ALTER TABLE "os_projects" ADD CONSTRAINT "os_projects_event_id_team_id_os_teams_event_id_id_fk" FOREIGN KEY ("event_id","team_id") REFERENCES "public"."os_teams"("event_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "os_submissions" ADD CONSTRAINT "os_submissions_project_id_os_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."os_projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "os_submissions" ADD CONSTRAINT "os_submissions_submitted_by_users_id_fk" FOREIGN KEY ("submitted_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "os_tasks" ADD CONSTRAINT "os_tasks_project_id_os_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."os_projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "os_team_invites" ADD CONSTRAINT "os_team_invites_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "os_team_invites" ADD CONSTRAINT "os_team_invites_event_id_team_id_os_teams_event_id_id_fk" FOREIGN KEY ("event_id","team_id") REFERENCES "public"."os_teams"("event_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "os_team_members" ADD CONSTRAINT "os_team_members_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "os_team_members" ADD CONSTRAINT "os_team_members_event_id_team_id_os_teams_event_id_id_fk" FOREIGN KEY ("event_id","team_id") REFERENCES "public"."os_teams"("event_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "os_teams" ADD CONSTRAINT "os_teams_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "os_teams" ADD CONSTRAINT "os_teams_captain_id_users_id_fk" FOREIGN KEY ("captain_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "os_project_team_uq" ON "os_projects" USING btree ("event_id","team_id");--> statement-breakpoint
CREATE UNIQUE INDEX "os_project_event_id_uq" ON "os_projects" USING btree ("event_id","id");--> statement-breakpoint
CREATE UNIQUE INDEX "os_submission_revision_uq" ON "os_submissions" USING btree ("project_id","revision");--> statement-breakpoint
CREATE INDEX "os_tasks_project_idx" ON "os_tasks" USING btree ("project_id","id");--> statement-breakpoint
CREATE UNIQUE INDEX "os_team_invite_uq" ON "os_team_invites" USING btree ("event_id","team_id","user_id");--> statement-breakpoint
CREATE INDEX "os_team_invite_user_idx" ON "os_team_invites" USING btree ("event_id","user_id");--> statement-breakpoint
CREATE INDEX "os_team_members_team_idx" ON "os_team_members" USING btree ("event_id","team_id");--> statement-breakpoint
CREATE UNIQUE INDEX "os_team_event_name_uq" ON "os_teams" USING btree ("event_id",lower("name"));--> statement-breakpoint
--> statement-breakpoint
DO $$
DECLARE tbl text;
DECLARE api_role text;
BEGIN
  FOREACH tbl IN ARRAY ARRAY['os_teams', 'os_team_members', 'os_team_invites', 'os_projects', 'os_tasks', 'os_submissions'] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', tbl);
    EXECUTE format('REVOKE ALL ON public.%I FROM PUBLIC', tbl);
    FOREACH api_role IN ARRAY ARRAY['anon', 'authenticated', 'service_role'] LOOP
      IF EXISTS (SELECT FROM pg_roles WHERE rolname = api_role) THEN
        EXECUTE format('REVOKE ALL ON public.%I FROM %I', tbl, api_role);
      END IF;
    END LOOP;
  END LOOP;
END $$;
--> statement-breakpoint
CREATE TABLE "os_assignments" (
	"id" text PRIMARY KEY NOT NULL,
	"round_id" text NOT NULL,
	"project_id" text NOT NULL,
	"submission_id" text NOT NULL,
	"judge_id" text NOT NULL,
	"values" jsonb,
	"note" text DEFAULT '' NOT NULL,
	"recusal" text,
	"locked_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "os_rounds" (
	"id" text PRIMARY KEY NOT NULL,
	"event_id" text NOT NULL,
	"name" text NOT NULL,
	"minimum_judges" integer NOT NULL,
	"criteria" jsonb NOT NULL,
	"state" text DEFAULT 'draft' NOT NULL,
	"published" jsonb,
	"published_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "os_rounds_state_ck" CHECK (state in ('draft', 'open', 'published'))
);
--> statement-breakpoint
ALTER TABLE "os_assignments" ADD CONSTRAINT "os_assignments_round_id_os_rounds_id_fk" FOREIGN KEY ("round_id") REFERENCES "public"."os_rounds"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "os_assignments" ADD CONSTRAINT "os_assignments_project_id_os_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."os_projects"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "os_assignments" ADD CONSTRAINT "os_assignments_submission_id_os_submissions_id_fk" FOREIGN KEY ("submission_id") REFERENCES "public"."os_submissions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "os_assignments" ADD CONSTRAINT "os_assignments_judge_id_users_id_fk" FOREIGN KEY ("judge_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "os_rounds" ADD CONSTRAINT "os_rounds_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "os_panel_member_uq" ON "os_assignments" USING btree ("round_id","project_id","judge_id");--> statement-breakpoint
CREATE INDEX "os_assignments_judge_idx" ON "os_assignments" USING btree ("judge_id","round_id");--> statement-breakpoint
CREATE INDEX "os_rounds_event_idx" ON "os_rounds" USING btree ("event_id","id");
--> statement-breakpoint
DO $$
DECLARE tbl text;
DECLARE api_role text;
BEGIN
  FOREACH tbl IN ARRAY ARRAY['os_rounds', 'os_assignments'] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', tbl);
    EXECUTE format('REVOKE ALL ON public.%I FROM PUBLIC', tbl);
    FOREACH api_role IN ARRAY ARRAY['anon', 'authenticated', 'service_role'] LOOP
      IF EXISTS (SELECT FROM pg_roles WHERE rolname = api_role) THEN
        EXECUTE format('REVOKE ALL ON public.%I FROM %I', tbl, api_role);
      END IF;
    END LOOP;
  END LOOP;
END $$;
--> statement-breakpoint
ALTER TABLE "os_audit" ADD COLUMN "detail" text;
