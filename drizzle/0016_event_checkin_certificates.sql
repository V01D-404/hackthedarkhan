CREATE TABLE "os_certificates" (
	"event_id" text NOT NULL,
	"user_id" text NOT NULL,
	"code" text NOT NULL,
	"issued_at" timestamp with time zone DEFAULT now() NOT NULL,
	"revoked_at" timestamp with time zone,
	CONSTRAINT "os_certificates_event_id_user_id_pk" PRIMARY KEY("event_id","user_id"),
	CONSTRAINT "os_certificates_code_unique" UNIQUE("code")
);
--> statement-breakpoint
CREATE TABLE "os_tickets" (
	"event_id" text NOT NULL,
	"user_id" text NOT NULL,
	"token" text NOT NULL,
	"checked_in_at" timestamp with time zone,
	"checked_in_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "os_tickets_event_id_user_id_pk" PRIMARY KEY("event_id","user_id"),
	CONSTRAINT "os_tickets_token_unique" UNIQUE("token")
);
--> statement-breakpoint
ALTER TABLE "os_certificates" ADD CONSTRAINT "os_certificates_event_id_user_id_os_tickets_event_id_user_id_fk" FOREIGN KEY ("event_id","user_id") REFERENCES "public"."os_tickets"("event_id","user_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "os_tickets" ADD CONSTRAINT "os_tickets_checked_in_by_users_id_fk" FOREIGN KEY ("checked_in_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "os_tickets" ADD CONSTRAINT "os_tickets_event_id_user_id_os_applications_event_id_user_id_fk" FOREIGN KEY ("event_id","user_id") REFERENCES "public"."os_applications"("event_id","user_id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
DO $$
DECLARE tbl text;
DECLARE api_role text;
BEGIN
  FOREACH tbl IN ARRAY ARRAY['os_tickets', 'os_certificates'] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', tbl);
    EXECUTE format('REVOKE ALL ON public.%I FROM PUBLIC', tbl);
    FOREACH api_role IN ARRAY ARRAY['anon', 'authenticated', 'service_role'] LOOP
      IF EXISTS (SELECT FROM pg_roles WHERE rolname = api_role) THEN
        EXECUTE format('REVOKE ALL ON public.%I FROM %I', tbl, api_role);
      END IF;
    END LOOP;
  END LOOP;
END $$;
