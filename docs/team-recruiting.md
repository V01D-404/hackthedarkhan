# Participant skill matching

After submitting a competition application, applicants can edit one to four skills on their application status page. Accepted participants can also edit them on Team building. Account signup alone does not make anyone eligible to join a team.

The captain (the creator while still an active member) can turn on recruiting and publish one to four skill needs. Recommendations rank up to five teams: same track and age band, open recruiting, active captain, available capacity, no submitted project, and at least one matching skill. Existing teams start closed.

Sending a request shares the participant's chosen skill tags with the captain. The participant can withdraw the request. The captain can decline or send a normal invitation, and the participant must accept the invitation to join. Requests do not reserve seats. No contact details, school records, private team-member skills or invite codes are included in matching data. Matching is deterministic and internal; no language model, paid credits or external provider are required.

Apply and verify the migration against the intended staging database before deploying this code there. No production migration is automatic. The timestamp 1796623000000 is intentionally between the dedicated portal migration and the first PR #6 migration, so a main-only release does not skip those future migrations. On staging where PR #6 migrations already ran, run the reviewed idempotent SQL and record the historical checksum in the same transaction; normal Drizzle migrate skips timestamps below the latest existing entry. Reconcile the journal indices and schema snapshots before combining the branches. Confirm the final eligibility and privacy wording before public rollout.

For local smoke testing, start a fresh app on 127.0.0.1:3138 with PGlite memory:// and seeded fictional accounts (no external models or mail), then run node scripts/check-team-recruiting-local.mjs. This checks the authenticated Team building route, skill persistence, matching scope and the request/invite/accept sequence. Verify desktop and mobile visual behavior separately before rollout.
