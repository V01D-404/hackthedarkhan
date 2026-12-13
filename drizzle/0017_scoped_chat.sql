CREATE TABLE "os_chat_channels" (
	"id" text PRIMARY KEY NOT NULL,
	"kind" text NOT NULL,
	"slug" text NOT NULL,
	"name" text NOT NULL,
	"event_id" text,
	"team_id" text,
	"revision" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "os_chat_channel_scope_ck" CHECK (
    ("os_chat_channels"."kind" = 'global' and "os_chat_channels"."slug" = 'global' and "os_chat_channels"."event_id" is null and "os_chat_channels"."team_id" is null)
    or ("os_chat_channels"."kind" in ('event','track','announcement') and "os_chat_channels"."event_id" is not null and "os_chat_channels"."team_id" is null)
    or ("os_chat_channels"."kind" = 'team' and "os_chat_channels"."event_id" is not null and "os_chat_channels"."team_id" is not null)
  )
);
--> statement-breakpoint
CREATE TABLE "os_chat_members" (
	"channel_id" text NOT NULL,
	"user_id" text NOT NULL,
	CONSTRAINT "os_chat_members_channel_id_user_id_pk" PRIMARY KEY("channel_id","user_id")
);
--> statement-breakpoint
CREATE TABLE "os_chat_messages" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "os_chat_messages_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"channel_id" text NOT NULL,
	"author_id" text,
	"text" text NOT NULL,
	"reply_to" integer,
	"mentions" jsonb NOT NULL,
	"hidden_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "os_chat_message_text_ck" CHECK (char_length("os_chat_messages"."text") between 1 and 2000)
);
--> statement-breakpoint
CREATE TABLE "os_chat_mutes" (
	"channel_id" text NOT NULL,
	"user_id" text NOT NULL,
	"until" timestamp with time zone NOT NULL,
	CONSTRAINT "os_chat_mutes_channel_id_user_id_pk" PRIMARY KEY("channel_id","user_id")
);
--> statement-breakpoint
CREATE TABLE "os_chat_presence" (
	"channel_id" text NOT NULL,
	"user_id" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"typing_until" timestamp with time zone,
	CONSTRAINT "os_chat_presence_channel_id_user_id_pk" PRIMARY KEY("channel_id","user_id")
);
--> statement-breakpoint
CREATE TABLE "os_chat_reactions" (
	"message_id" integer NOT NULL,
	"user_id" text NOT NULL,
	"reaction" text NOT NULL,
	CONSTRAINT "os_chat_reactions_message_id_user_id_reaction_pk" PRIMARY KEY("message_id","user_id","reaction"),
	CONSTRAINT "os_chat_reaction_ck" CHECK (reaction in ('like', 'celebrate', 'thanks'))
);
--> statement-breakpoint
CREATE TABLE "os_chat_reads" (
	"channel_id" text NOT NULL,
	"user_id" text NOT NULL,
	"through" integer NOT NULL,
	CONSTRAINT "os_chat_reads_channel_id_user_id_pk" PRIMARY KEY("channel_id","user_id")
);
--> statement-breakpoint
CREATE TABLE "os_chat_reports" (
	"id" text PRIMARY KEY NOT NULL,
	"channel_id" text NOT NULL,
	"message_id" integer NOT NULL,
	"reporter_id" text,
	"reason" text NOT NULL,
	"resolved_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "os_chat_report_reason_ck" CHECK (reason in ('spam', 'harassment', 'unsafe', 'other'))
);
--> statement-breakpoint
ALTER TABLE "os_chat_channels" ADD CONSTRAINT "os_chat_channels_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "os_chat_channels" ADD CONSTRAINT "os_chat_channels_event_id_team_id_os_teams_event_id_id_fk" FOREIGN KEY ("event_id","team_id") REFERENCES "public"."os_teams"("event_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "os_chat_members" ADD CONSTRAINT "os_chat_members_channel_id_os_chat_channels_id_fk" FOREIGN KEY ("channel_id") REFERENCES "public"."os_chat_channels"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "os_chat_members" ADD CONSTRAINT "os_chat_members_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "os_chat_messages" ADD CONSTRAINT "os_chat_messages_channel_id_os_chat_channels_id_fk" FOREIGN KEY ("channel_id") REFERENCES "public"."os_chat_channels"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "os_chat_messages" ADD CONSTRAINT "os_chat_messages_author_id_users_id_fk" FOREIGN KEY ("author_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "os_chat_mutes" ADD CONSTRAINT "os_chat_mutes_channel_id_os_chat_channels_id_fk" FOREIGN KEY ("channel_id") REFERENCES "public"."os_chat_channels"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "os_chat_mutes" ADD CONSTRAINT "os_chat_mutes_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "os_chat_presence" ADD CONSTRAINT "os_chat_presence_channel_id_os_chat_channels_id_fk" FOREIGN KEY ("channel_id") REFERENCES "public"."os_chat_channels"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "os_chat_presence" ADD CONSTRAINT "os_chat_presence_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "os_chat_reactions" ADD CONSTRAINT "os_chat_reactions_message_id_os_chat_messages_id_fk" FOREIGN KEY ("message_id") REFERENCES "public"."os_chat_messages"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "os_chat_reactions" ADD CONSTRAINT "os_chat_reactions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "os_chat_reads" ADD CONSTRAINT "os_chat_reads_channel_id_os_chat_channels_id_fk" FOREIGN KEY ("channel_id") REFERENCES "public"."os_chat_channels"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "os_chat_reads" ADD CONSTRAINT "os_chat_reads_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "os_chat_reports" ADD CONSTRAINT "os_chat_reports_channel_id_os_chat_channels_id_fk" FOREIGN KEY ("channel_id") REFERENCES "public"."os_chat_channels"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "os_chat_reports" ADD CONSTRAINT "os_chat_reports_message_id_os_chat_messages_id_fk" FOREIGN KEY ("message_id") REFERENCES "public"."os_chat_messages"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "os_chat_reports" ADD CONSTRAINT "os_chat_reports_reporter_id_users_id_fk" FOREIGN KEY ("reporter_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "os_chat_global_uq" ON "os_chat_channels" USING btree ("slug") WHERE "os_chat_channels"."event_id" is null;--> statement-breakpoint
CREATE UNIQUE INDEX "os_chat_event_slug_uq" ON "os_chat_channels" USING btree ("event_id","slug") WHERE "os_chat_channels"."event_id" is not null;--> statement-breakpoint
CREATE INDEX "os_chat_channel_kind_idx" ON "os_chat_channels" USING btree ("event_id","kind");--> statement-breakpoint
CREATE INDEX "os_chat_members_user_idx" ON "os_chat_members" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "os_chat_message_cursor_idx" ON "os_chat_messages" USING btree ("channel_id","id");--> statement-breakpoint
CREATE INDEX "os_chat_presence_expiry_idx" ON "os_chat_presence" USING btree ("channel_id","expires_at");--> statement-breakpoint
CREATE UNIQUE INDEX "os_chat_report_once_uq" ON "os_chat_reports" USING btree ("message_id","reporter_id");--> statement-breakpoint
CREATE INDEX "os_chat_report_queue_idx" ON "os_chat_reports" USING btree ("channel_id","resolved_at","created_at");
--> statement-breakpoint
DO $$
DECLARE tbl text;
DECLARE api_role text;
BEGIN
  FOREACH tbl IN ARRAY ARRAY['os_chat_channels', 'os_chat_members', 'os_chat_messages', 'os_chat_reactions', 'os_chat_reports', 'os_chat_mutes', 'os_chat_reads', 'os_chat_presence'] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', tbl);
    EXECUTE format('REVOKE ALL ON public.%I FROM PUBLIC', tbl);
    FOREACH api_role IN ARRAY ARRAY['anon', 'authenticated', 'service_role'] LOOP
      IF EXISTS (SELECT FROM pg_roles WHERE rolname = api_role) THEN
        EXECUTE format('REVOKE ALL ON public.%I FROM %I', tbl, api_role);
      END IF;
    END LOOP;
  END LOOP;
  REVOKE ALL ON SEQUENCE public.os_chat_messages_id_seq FROM PUBLIC;
  FOREACH api_role IN ARRAY ARRAY['anon', 'authenticated', 'service_role'] LOOP
    IF EXISTS (SELECT FROM pg_roles WHERE rolname = api_role) THEN
      EXECUTE format('REVOKE ALL ON SEQUENCE public.os_chat_messages_id_seq FROM %I', api_role);
    END IF;
  END LOOP;
END $$;
