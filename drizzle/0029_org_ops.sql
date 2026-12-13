-- Organizer operations: task board on the existing os_checklist table and sponsor-logo review on os_logos.
-- Additive and backward-compatible: nullable columns or columns with defaults, no drops, renames or deletes.
-- Existing checklist rows keep their id, title and done state and become P4 tasks without an assignee.
ALTER TABLE os_checklist ADD COLUMN IF NOT EXISTS description text NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE os_checklist ADD COLUMN IF NOT EXISTS assignee_id text REFERENCES users(id) ON DELETE SET NULL;
--> statement-breakpoint
ALTER TABLE os_checklist ADD COLUMN IF NOT EXISTS priority integer NOT NULL DEFAULT 4;
--> statement-breakpoint
ALTER TABLE os_checklist ADD COLUMN IF NOT EXISTS due_at timestamptz;
--> statement-breakpoint
ALTER TABLE os_checklist ADD COLUMN IF NOT EXISTS due_time boolean NOT NULL DEFAULT false;
--> statement-breakpoint
ALTER TABLE os_checklist ADD COLUMN IF NOT EXISTS completed_at timestamptz;
--> statement-breakpoint
ALTER TABLE os_checklist ADD COLUMN IF NOT EXISTS completed_by text REFERENCES users(id) ON DELETE SET NULL;
--> statement-breakpoint
ALTER TABLE os_checklist ADD COLUMN IF NOT EXISTS created_by text REFERENCES users(id) ON DELETE SET NULL;
--> statement-breakpoint
ALTER TABLE os_checklist ADD COLUMN IF NOT EXISTS created_at timestamptz NOT NULL DEFAULT now();
--> statement-breakpoint
ALTER TABLE os_checklist ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();
--> statement-breakpoint
ALTER TABLE os_checklist ADD COLUMN IF NOT EXISTS deleted_at timestamptz;
--> statement-breakpoint
ALTER TABLE os_checklist ADD COLUMN IF NOT EXISTS deleted_by text REFERENCES users(id) ON DELETE SET NULL;
--> statement-breakpoint
DO $$ BEGIN
  IF NOT EXISTS (SELECT FROM pg_constraint WHERE conname = 'os_checklist_priority_ck') THEN
    ALTER TABLE os_checklist ADD CONSTRAINT os_checklist_priority_ck CHECK (priority BETWEEN 1 AND 4);
  END IF;
  IF NOT EXISTS (SELECT FROM pg_constraint WHERE conname = 'os_checklist_description_ck') THEN
    ALTER TABLE os_checklist ADD CONSTRAINT os_checklist_description_ck CHECK (length(description) <= 1000);
  END IF;
  -- Legacy rows predate the 120-character form limit check; enforce it for new and changed rows only.
  IF NOT EXISTS (SELECT FROM pg_constraint WHERE conname = 'os_checklist_title_ck') THEN
    ALTER TABLE os_checklist ADD CONSTRAINT os_checklist_title_ck CHECK (length(title) BETWEEN 1 AND 120) NOT VALID;
  END IF;
END $$;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS os_checklist_board_idx ON os_checklist(event_id, deleted_at, done, priority, due_at);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS os_checklist_assignee_idx ON os_checklist(assignee_id) WHERE deleted_at IS NULL;
--> statement-breakpoint
ALTER TABLE os_logos ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'pending';
--> statement-breakpoint
ALTER TABLE os_logos ADD COLUMN IF NOT EXISTS position integer NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE os_logos ADD COLUMN IF NOT EXISTS reason text NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE os_logos ADD COLUMN IF NOT EXISTS owner_id text REFERENCES users(id) ON DELETE SET NULL;
--> statement-breakpoint
ALTER TABLE os_logos ADD COLUMN IF NOT EXISTS created_at timestamptz NOT NULL DEFAULT now();
--> statement-breakpoint
ALTER TABLE os_logos ADD COLUMN IF NOT EXISTS reviewed_by text REFERENCES users(id) ON DELETE SET NULL;
--> statement-breakpoint
ALTER TABLE os_logos ADD COLUMN IF NOT EXISTS reviewed_at timestamptz;
--> statement-breakpoint
-- Carry the earlier organizer decision forward: a logo already marked approved stays public, others wait for review.
UPDATE os_logos SET status = 'approved' WHERE status = 'pending' AND reviewed_at IS NULL AND details->>'approved' = 'true';
--> statement-breakpoint
UPDATE os_logos SET position = (details->>'position')::integer
  WHERE position = 0 AND reviewed_at IS NULL AND details->>'position' ~ '^[0-9]{1,2}$';
--> statement-breakpoint
DO $$ BEGIN
  IF NOT EXISTS (SELECT FROM pg_constraint WHERE conname = 'os_logos_status_ck') THEN
    ALTER TABLE os_logos ADD CONSTRAINT os_logos_status_ck CHECK (status IN ('pending', 'approved', 'rejected'));
  END IF;
  IF NOT EXISTS (SELECT FROM pg_constraint WHERE conname = 'os_logos_position_ck') THEN
    ALTER TABLE os_logos ADD CONSTRAINT os_logos_position_ck CHECK (position BETWEEN 0 AND 99);
  END IF;
  IF NOT EXISTS (SELECT FROM pg_constraint WHERE conname = 'os_logos_reason_ck') THEN
    ALTER TABLE os_logos ADD CONSTRAINT os_logos_reason_ck CHECK (length(reason) <= 300 AND (status <> 'rejected' OR length(reason) >= 3));
  END IF;
END $$;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS os_logos_public_idx ON os_logos(event_id, status, position);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS os_logos_owner_idx ON os_logos(owner_id);
