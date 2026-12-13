CREATE TABLE "os_chat_attachments" (
	"message_id" integer PRIMARY KEY NOT NULL,
	"image" "bytea" NOT NULL,
	CONSTRAINT "os_chat_attachment_size_ck" CHECK (octet_length("os_chat_attachments"."image") between 1 and 524288)
);
--> statement-breakpoint
ALTER TABLE "os_chat_attachments" ADD CONSTRAINT "os_chat_attachments_message_id_os_chat_messages_id_fk" FOREIGN KEY ("message_id") REFERENCES "public"."os_chat_messages"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE public.os_chat_attachments ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
REVOKE ALL ON public.os_chat_attachments FROM PUBLIC;
--> statement-breakpoint
DO $$
DECLARE api_role text;
BEGIN
  FOREACH api_role IN ARRAY ARRAY['anon', 'authenticated', 'service_role'] LOOP
    IF EXISTS (SELECT FROM pg_roles WHERE rolname = api_role) THEN
      EXECUTE format('REVOKE ALL ON public.os_chat_attachments FROM %I', api_role);
    END IF;
  END LOOP;
  IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'htd_runtime') THEN
    GRANT SELECT, INSERT ON public.os_chat_attachments TO htd_runtime;
    CREATE POLICY htd_backend ON public.os_chat_attachments TO htd_runtime USING (true) WITH CHECK (true);
  END IF;
END $$;
