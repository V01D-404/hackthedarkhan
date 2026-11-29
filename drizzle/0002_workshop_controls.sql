ALTER TABLE "event_settings" ADD COLUMN "guide_enabled" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "projects" ADD COLUMN "expo_consent" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "projects" ADD COLUMN "expo_approved" boolean DEFAULT false NOT NULL;