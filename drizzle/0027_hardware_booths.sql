-- HTD 2027 hardware reservations, 3D printer slots, engineering material declarations, official submission
-- fields, category-change requests and booth guarantees. Additive only: no drops, renames or deletes.
-- The server checks every rule first under row locks; the triggers and partial unique indexes below are the
-- second line of defence and raise `htd_rule: <code>` (SQLSTATE 23514), which the API maps to HTTP 409.
CREATE TABLE IF NOT EXISTS os_hw_items(
 id text PRIMARY KEY,
 event_id text NOT NULL REFERENCES events(id),
 name text NOT NULL CHECK (length(name) BETWEEN 2 AND 80),
 note text NOT NULL DEFAULT '' CHECK (length(note) <= 300),
 total integer NOT NULL CHECK (total BETWEEN 0 AND 500),
 team_limit integer NOT NULL DEFAULT 1 CHECK (team_limit BETWEEN 1 AND 20),
 supervised boolean NOT NULL DEFAULT false,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(event_id, id));
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS os_hw_item_name_uq ON os_hw_items(event_id, lower(name));
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS os_hw_reservations(
 id text PRIMARY KEY,
 event_id text NOT NULL,
 item_id text NOT NULL,
 team_id text NOT NULL,
 quantity integer NOT NULL DEFAULT 1 CHECK (quantity BETWEEN 1 AND 20),
 status text NOT NULL DEFAULT 'reserved' CHECK (status IN ('reserved', 'handed_out', 'returned', 'cancelled')),
 reserved_by text REFERENCES users(id) ON DELETE SET NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 handed_out_at timestamptz,
 handed_out_by text REFERENCES users(id) ON DELETE SET NULL,
 closed_at timestamptz,
 closed_by text REFERENCES users(id) ON DELETE SET NULL,
 FOREIGN KEY(event_id, item_id) REFERENCES os_hw_items(event_id, id),
 FOREIGN KEY(event_id, team_id) REFERENCES os_teams(event_id, id) ON DELETE CASCADE,
 CONSTRAINT os_hw_res_closed_ck CHECK ((status IN ('returned', 'cancelled')) = (closed_at IS NOT NULL)),
 CONSTRAINT os_hw_res_handed_ck CHECK (status NOT IN ('handed_out', 'returned') OR handed_out_at IS NOT NULL));
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS os_hw_res_active_idx ON os_hw_reservations(item_id) WHERE status IN ('reserved', 'handed_out');
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS os_hw_res_team_idx ON os_hw_reservations(event_id, team_id);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS os_printer_slots(
 id text PRIMARY KEY,
 event_id text NOT NULL REFERENCES events(id),
 printer text NOT NULL CHECK (length(printer) BETWEEN 1 AND 60),
 starts_at timestamptz NOT NULL,
 ends_at timestamptz NOT NULL,
 note text NOT NULL DEFAULT '' CHECK (length(note) <= 300),
 closed_at timestamptz,
 created_by text REFERENCES users(id) ON DELETE SET NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 CONSTRAINT os_printer_slot_span_ck CHECK (ends_at > starts_at AND ends_at <= starts_at + interval '12 hours'),
 UNIQUE(event_id, id));
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS os_printer_slot_uq ON os_printer_slots(event_id, lower(printer), starts_at);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS os_printer_bookings(
 id text PRIMARY KEY,
 event_id text NOT NULL,
 slot_id text NOT NULL,
 team_id text NOT NULL,
 status text NOT NULL DEFAULT 'reserved' CHECK (status IN ('reserved', 'handed_out', 'returned', 'cancelled')),
 reserved_by text REFERENCES users(id) ON DELETE SET NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 handed_out_at timestamptz,
 handed_out_by text REFERENCES users(id) ON DELETE SET NULL,
 closed_at timestamptz,
 closed_by text REFERENCES users(id) ON DELETE SET NULL,
 FOREIGN KEY(event_id, slot_id) REFERENCES os_printer_slots(event_id, id),
 FOREIGN KEY(event_id, team_id) REFERENCES os_teams(event_id, id) ON DELETE CASCADE,
 CONSTRAINT os_printer_booking_closed_ck CHECK ((status IN ('returned', 'cancelled')) = (closed_at IS NOT NULL)),
 CONSTRAINT os_printer_booking_handed_ck CHECK (status NOT IN ('handed_out', 'returned') OR handed_out_at IS NOT NULL));
--> statement-breakpoint
-- Slot capacity is exactly one active booking: a second concurrent booking can never commit.
CREATE UNIQUE INDEX IF NOT EXISTS os_printer_booking_slot_uq ON os_printer_bookings(slot_id) WHERE status IN ('reserved', 'handed_out');
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS os_printer_booking_team_idx ON os_printer_bookings(event_id, team_id);
--> statement-breakpoint
-- Official rules §6.3: engineering teams declare parts, materials and tools in advance; organizers review.
CREATE TABLE IF NOT EXISTS os_materials(
 event_id text NOT NULL,
 team_id text NOT NULL,
 parts text NOT NULL DEFAULT '' CHECK (length(parts) <= 2000),
 tools text NOT NULL DEFAULT '' CHECK (length(tools) <= 1000),
 risky boolean NOT NULL DEFAULT false,
 revision integer NOT NULL DEFAULT 1 CHECK (revision > 0),
 updated_by text REFERENCES users(id) ON DELETE SET NULL,
 updated_at timestamptz NOT NULL DEFAULT now(),
 reviewed_at timestamptz,
 reviewed_by text REFERENCES users(id) ON DELETE SET NULL,
 review_note text NOT NULL DEFAULT '' CHECK (length(review_note) <= 300),
 PRIMARY KEY(event_id, team_id),
 FOREIGN KEY(event_id, team_id) REFERENCES os_teams(event_id, id) ON DELETE CASCADE);
--> statement-breakpoint
-- Official rules §9 submission content (problem, solution, evidence, contributions, mentor help, prior work,
-- AI use, sources and licences, future plan, code/media links). Nullable: existing projects are untouched.
ALTER TABLE os_projects ADD COLUMN IF NOT EXISTS details jsonb;
--> statement-breakpoint
-- Official rules §4.1: a category may change once, with organizer approval, before the submission deadline.
CREATE TABLE IF NOT EXISTS os_category_changes(
 id text PRIMARY KEY,
 event_id text NOT NULL,
 project_id text NOT NULL,
 from_category text NOT NULL CHECK (from_category IN ('digital', 'engineering', 'open')),
 to_category text NOT NULL CHECK (to_category IN ('digital', 'engineering', 'open')),
 reason text NOT NULL CHECK (length(reason) BETWEEN 5 AND 500),
 status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected', 'withdrawn')),
 requested_by text REFERENCES users(id) ON DELETE SET NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 decided_by text REFERENCES users(id) ON DELETE SET NULL,
 decided_at timestamptz,
 FOREIGN KEY(event_id, project_id) REFERENCES os_projects(event_id, id) ON DELETE CASCADE,
 CONSTRAINT os_category_change_diff_ck CHECK (from_category <> to_category),
 CONSTRAINT os_category_change_decided_ck CHECK ((status = 'pending') = (decided_at IS NULL)));
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS os_category_change_pending_uq ON os_category_changes(project_id) WHERE status = 'pending';
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS os_category_change_once_uq ON os_category_changes(project_id) WHERE status = 'approved';
--> statement-breakpoint
-- Carry over the earlier single-claim Arduino stock so no reservation is lost (no rows are deleted).
INSERT INTO os_hw_items(id, event_id, name, total, team_limit)
SELECT 'legacy-arduino-' || st.event_id, st.event_id, 'Arduino иж бүрдэл',
 GREATEST(st.total, (SELECT count(*)::integer FROM os_claims c WHERE c.event_id = st.event_id AND c.kind = 'arduino')), 1
FROM os_stock st WHERE st.kind = 'arduino' AND st.total > 0
ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO os_hw_reservations(id, event_id, item_id, team_id, quantity, status, created_at)
SELECT 'legacy-' || md5(c.event_id || '/' || c.team_id), c.event_id, 'legacy-arduino-' || c.event_id, c.team_id, 1, 'reserved', c.created_at
FROM os_claims c
WHERE c.kind = 'arduino' AND EXISTS (SELECT FROM os_hw_items i WHERE i.id = 'legacy-arduino-' || c.event_id)
 AND NOT EXISTS (SELECT FROM os_hw_reservations x WHERE x.id = 'legacy-' || md5(c.event_id || '/' || c.team_id))
ON CONFLICT DO NOTHING;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION htd_hardware_rules() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE item os_hw_items%ROWTYPE;
DECLARE slot os_printer_slots%ROWTYPE;
DECLARE n integer;
BEGIN
  IF TG_TABLE_NAME = 'os_hw_items' THEN
    SELECT COALESCE(sum(quantity), 0) INTO n FROM os_hw_reservations
      WHERE item_id = NEW.id AND status IN ('reserved', 'handed_out');
    IF NEW.total < n THEN RAISE EXCEPTION 'htd_rule: below_reserved' USING ERRCODE = 'check_violation'; END IF;
    RETURN NEW;
  END IF;
  IF TG_OP = 'UPDATE' THEN
    -- Field references stay inside per-table branches: PL/pgSQL resolves NEW.<column> only when evaluated.
    IF NEW.event_id IS DISTINCT FROM OLD.event_id OR NEW.team_id IS DISTINCT FROM OLD.team_id THEN
      RAISE EXCEPTION 'htd_rule: reservation_immutable' USING ERRCODE = 'check_violation';
    END IF;
    IF TG_TABLE_NAME = 'os_hw_reservations' THEN
      IF NEW.item_id IS DISTINCT FROM OLD.item_id OR NEW.quantity IS DISTINCT FROM OLD.quantity THEN
        RAISE EXCEPTION 'htd_rule: reservation_immutable' USING ERRCODE = 'check_violation';
      END IF;
    ELSIF NEW.slot_id IS DISTINCT FROM OLD.slot_id THEN
      RAISE EXCEPTION 'htd_rule: reservation_immutable' USING ERRCODE = 'check_violation';
    END IF;
    IF NEW.status IS DISTINCT FROM OLD.status AND NOT (
      (OLD.status = 'reserved' AND NEW.status IN ('handed_out', 'cancelled')) OR
      (OLD.status = 'handed_out' AND NEW.status = 'returned')) THEN
      RAISE EXCEPTION 'htd_rule: reservation_state' USING ERRCODE = 'check_violation';
    END IF;
    RETURN NEW;
  END IF;
  -- INSERT: a reservation always starts as 'reserved'.
  IF NEW.status <> 'reserved' THEN RAISE EXCEPTION 'htd_rule: reservation_state' USING ERRCODE = 'check_violation'; END IF;
  IF TG_TABLE_NAME = 'os_hw_reservations' THEN
    -- Same lock the application takes: concurrent reservations of one item run one at a time.
    SELECT * INTO item FROM os_hw_items WHERE id = NEW.item_id AND event_id = NEW.event_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'htd_rule: item_missing' USING ERRCODE = 'check_violation'; END IF;
    SELECT COALESCE(sum(quantity), 0) INTO n FROM os_hw_reservations
      WHERE item_id = NEW.item_id AND status IN ('reserved', 'handed_out');
    IF n + NEW.quantity > item.total THEN RAISE EXCEPTION 'htd_rule: out_of_stock' USING ERRCODE = 'check_violation'; END IF;
    SELECT COALESCE(sum(quantity), 0) INTO n FROM os_hw_reservations
      WHERE item_id = NEW.item_id AND team_id = NEW.team_id AND status IN ('reserved', 'handed_out');
    IF n + NEW.quantity > item.team_limit THEN RAISE EXCEPTION 'htd_rule: team_limit' USING ERRCODE = 'check_violation'; END IF;
  ELSE
    -- Team row first, then the slot row (the application uses the same order).
    PERFORM 1 FROM os_teams WHERE event_id = NEW.event_id AND id = NEW.team_id FOR NO KEY UPDATE;
    SELECT * INTO slot FROM os_printer_slots WHERE id = NEW.slot_id AND event_id = NEW.event_id FOR UPDATE;
    IF NOT FOUND OR slot.closed_at IS NOT NULL THEN RAISE EXCEPTION 'htd_rule: slot_closed' USING ERRCODE = 'check_violation'; END IF;
    IF slot.starts_at <= now() THEN RAISE EXCEPTION 'htd_rule: slot_past' USING ERRCODE = 'check_violation'; END IF;
    IF EXISTS (SELECT FROM os_printer_bookings WHERE slot_id = NEW.slot_id AND status IN ('reserved', 'handed_out')) THEN
      RAISE EXCEPTION 'htd_rule: slot_taken' USING ERRCODE = 'check_violation';
    END IF;
    SELECT count(*) INTO n FROM os_printer_bookings b JOIN os_printer_slots s ON s.id = b.slot_id
      WHERE b.event_id = NEW.event_id AND b.team_id = NEW.team_id AND b.status IN ('reserved', 'handed_out') AND s.ends_at > now();
    IF n >= 2 THEN RAISE EXCEPTION 'htd_rule: printer_team_limit' USING ERRCODE = 'check_violation'; END IF;
  END IF;
  RETURN NEW;
END $$;
--> statement-breakpoint
DROP TRIGGER IF EXISTS htd_hw_item_rules ON os_hw_items;
--> statement-breakpoint
CREATE TRIGGER htd_hw_item_rules BEFORE UPDATE OF total ON os_hw_items FOR EACH ROW EXECUTE FUNCTION htd_hardware_rules();
--> statement-breakpoint
DROP TRIGGER IF EXISTS htd_hw_reservation_rules ON os_hw_reservations;
--> statement-breakpoint
CREATE TRIGGER htd_hw_reservation_rules BEFORE INSERT OR UPDATE ON os_hw_reservations FOR EACH ROW EXECUTE FUNCTION htd_hardware_rules();
--> statement-breakpoint
DROP TRIGGER IF EXISTS htd_printer_booking_rules ON os_printer_bookings;
--> statement-breakpoint
CREATE TRIGGER htd_printer_booking_rules BEFORE INSERT OR UPDATE ON os_printer_bookings FOR EACH ROW EXECUTE FUNCTION htd_hardware_rules();
--> statement-breakpoint
-- Booth numbers (HTD 2027): assigned once on first submission (server, under the event_settings row lock,
-- from last_booth; UNIQUE(event_id, booth) since 0022) and never reassigned afterwards.
-- A submitted project's category changes only through one approved category-change request.
CREATE OR REPLACE FUNCTION htd_project_rules() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.event_id <> 'darkhan-os-2027' THEN RETURN NEW; END IF;
  IF OLD.booth IS NOT NULL AND NEW.booth IS DISTINCT FROM OLD.booth THEN
    RAISE EXCEPTION 'htd_rule: booth_fixed' USING ERRCODE = 'check_violation';
  END IF;
  IF OLD.booth IS NOT NULL AND OLD.category IS NOT NULL AND NEW.category IS DISTINCT FROM OLD.category
    AND NOT EXISTS (SELECT FROM os_category_changes WHERE project_id = NEW.id AND status = 'approved'
      AND from_category = OLD.category AND to_category = NEW.category) THEN
    RAISE EXCEPTION 'htd_rule: category_locked' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END $$;
--> statement-breakpoint
DROP TRIGGER IF EXISTS htd_project_rules ON os_projects;
--> statement-breakpoint
CREATE TRIGGER htd_project_rules BEFORE UPDATE OF booth, category ON os_projects FOR EACH ROW EXECUTE FUNCTION htd_project_rules();
--> statement-breakpoint
DO $$
DECLARE tbl text;
DECLARE r text;
BEGIN
 FOREACH tbl IN ARRAY ARRAY['os_hw_items','os_hw_reservations','os_printer_slots','os_printer_bookings','os_materials','os_category_changes'] LOOP
  EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', tbl);
  EXECUTE format('REVOKE ALL ON public.%I FROM PUBLIC', tbl);
  FOREACH r IN ARRAY ARRAY['anon','authenticated','service_role'] LOOP
   IF EXISTS(SELECT FROM pg_roles WHERE rolname = r) THEN
    EXECUTE format('REVOKE ALL ON public.%I FROM %I', tbl, r);
   END IF;
  END LOOP;
 END LOOP;
END $$;
