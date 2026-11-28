# Database schema

PostgreSQL. Source of truth: `src/server/db/schema.ts` (Drizzle). Migrations: `./drizzle/*.sql`
(`npm run db:generate` after a schema change, `npm run db:migrate` to apply on a real server; the embedded
development database migrates itself on start). All ids are UUID text; all tables have timestamps where it matters.

## Tables (27)

| Group | Table | Purpose | Key constraints |
|---|---|---|---|
| Identity | `users` | account (email lower-cased, scrypt hash, lockout counters, `is_fixture`) | unique `email` |
| | `user_profiles` | display name, locale, coarse age band (no date of birth) | PK = `user_id` |
| | `user_roles` | applicant / builder / crew / judge / organizer / admin | PK (`user_id`,`role`), CHECK role |
| | `sessions` | SHA-256 of the session token, expiry | unique `token_hash` |
| | `auth_tokens` | email-verify / password-reset tokens (hashed, expiring, single use) | unique `token_hash` |
| Event | `events`, `event_settings` | the event; lifecycle, capacity, team size, deadline, publication | CHECK lifecycle, CHECK team size 1–4 |
| | `tracks` | digital / engineering / open with provisional seats | FK event |
| Applications | `applications` | one per user per event; status review/accepted/waitlist/rejected/withdrawn | **unique (`event_id`,`user_id`)**, CHECK status, CHECK age band |
| | `application_status_history` | every status change with actor and note | FK application |
| | `consent_records` | participant-rules and guardian consent (draft policy version, guardian contact, verified by/at) | FK user/application |
| Teams | `teams` | name, track, age band | unique (`event_id`, lower(`name`)) |
| | `team_memberships` | membership with `left_at` | **partial unique (`application_id`) WHERE `left_at` IS NULL** → one active team per person |
| | `team_invitations` | pending/accepted/declined/withdrawn | partial unique (`team_id`,`application_id`) WHERE pending |
| | `dismissed_suggestions` | suggestions a user hid | PK (`user_id`,`application_id`) |
| Tickets | `participant_tickets` | opaque random token, check-in/out timestamps, revocation | unique `token`, unique `application_id` |
| | `check_in_records` | every scan attempt (checkin / duplicate / invalid / checkout) and who scanned | index by ticket, time |
| | `merchandise_inventory`, `merchandise_distributions` | stock and hand-outs | unique (`item_id`,`application_id`) |
| | `meal_distributions` | lunch / dinner | unique (`application_id`,`meal`) |
| Equipment | `equipment`, `equipment_loans` | stock, out-of-service count, loans with return condition | FK team |
| Projects | `projects` | one per team; draft/submitted; disclosure fields | **unique `team_id`** |
| | `project_submissions` | immutable snapshot of every submit (who, when, what) | FK project |
| | `submission_assets` | private uploaded evidence (name, type, size, storage key) | unique `storage_key` |
| Judging | `judge_assignments` | project ↔ judge, open/recused | unique (`project_id`,`judge_id`) |
| | `judge_conflicts` | declared conflict of interest | unique `assignment_id` |
| | `judge_scores` | five criteria, note, draft/locked | unique `assignment_id`; **CHECK 0–30 / 0–25 / 0–20 / 0–15 / 0–10** |
| Comms | `announcements`, `notifications` | in-app messages | — |
| Audit | `audit_logs` | append-only, bilingual, actor + entity | index by time, kind |
| Infra | `email_outbox`, `rate_limits` | queued mail; fixed-window counters | PK `key` |

## Integrity rules enforced by the database (not only by code)

- No duplicate applications, one active team per person, one project per team, one score per assignment.
- Rubric maxima and enum-like columns are CHECK constraints.
- Team capacity: invitations/accepts take a row lock on the team (`SELECT … FOR UPDATE`) and count members +
  pending invitations inside the same transaction.
- Check-in: `UPDATE participant_tickets SET checked_in_at = now() WHERE id = ? AND checked_in_at IS NULL` — only
  one concurrent scan can win.
- Capacity decisions lock `event_settings`; equipment lending locks the equipment row.

## Fictional fixtures vs real data

`users.is_fixture = true` marks the development cast (`…@fixtures.htd.test`), created only by `SEED_FIXTURES=1` /
`npm run db:seed` and only in CONCEPT / INTERNAL_TESTING. Registration cannot open until an administrator removes
them (`purgeFixtures`). No business data is hard-coded in UI components in live mode.

## Personal data kept

Email, display name, password hash, coarse age band, application choices, and — for under-18 applicants — a guardian
name and contact (visible to organizers only). No date of birth, phone number of the participant, school name,
government ID or address is collected.
