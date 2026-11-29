ALTER TABLE "event_settings" ADD COLUMN "public_signup_approved" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "event_settings" ADD COLUMN "schedule_published" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "submission_assets" ADD COLUMN "safety_status" text DEFAULT 'pending' NOT NULL;--> statement-breakpoint
ALTER TABLE "user_roles" ADD COLUMN "staff_authorized" boolean DEFAULT false NOT NULL;