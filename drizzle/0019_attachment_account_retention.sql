ALTER TABLE "os_chat_attachments" ADD COLUMN "author_id" text;--> statement-breakpoint
ALTER TABLE "os_chat_attachments" ADD CONSTRAINT "os_chat_attachments_author_id_users_id_fk" FOREIGN KEY ("author_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "os_chat_attachment_author_idx" ON "os_chat_attachments" USING btree ("author_id");
--> statement-breakpoint
UPDATE public.os_chat_attachments AS attachment
SET author_id = message.author_id
FROM public.os_chat_messages AS message
WHERE attachment.message_id = message.id AND attachment.author_id IS NULL AND message.author_id IS NOT NULL;
