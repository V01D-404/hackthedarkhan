ALTER TABLE "support_requests" ADD COLUMN "loan_id" text;--> statement-breakpoint
ALTER TABLE "tracks" ADD COLUMN "archived" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "support_requests" ADD CONSTRAINT "support_requests_loan_id_equipment_loans_id_fk" FOREIGN KEY ("loan_id") REFERENCES "public"."equipment_loans"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "submission_assets" ADD CONSTRAINT "assets_safety_status_ck" CHECK (safety_status in ('pending', 'cleared', 'rejected'));