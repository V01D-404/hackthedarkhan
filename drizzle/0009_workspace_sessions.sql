CREATE TABLE "workspace_sessions" (
	"code_hash" text PRIMARY KEY NOT NULL,
	"session_id" text NOT NULL,
	"host" text NOT NULL,
	"challenge" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"token_hash" text
);
--> statement-breakpoint
ALTER TABLE "workspace_sessions" ADD CONSTRAINT "workspace_sessions_session_id_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."sessions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "workspace_sessions_token_uq" ON "workspace_sessions" USING btree ("token_hash");--> statement-breakpoint
CREATE INDEX "workspace_sessions_expiry_idx" ON "workspace_sessions" USING btree ("expires_at");--> statement-breakpoint
CREATE INDEX "workspace_sessions_session_idx" ON "workspace_sessions" USING btree ("session_id");
--> statement-breakpoint
ALTER TABLE "workspace_sessions" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
REVOKE ALL ON "workspace_sessions" FROM PUBLIC;
--> statement-breakpoint
DO $$
DECLARE api_role text;
BEGIN
  FOREACH api_role IN ARRAY ARRAY['anon', 'authenticated', 'service_role'] LOOP
    IF EXISTS (SELECT FROM pg_roles WHERE rolname = api_role) THEN
      EXECUTE format('REVOKE ALL ON public.workspace_sessions FROM %I', api_role);
    END IF;
  END LOOP;
END $$;
