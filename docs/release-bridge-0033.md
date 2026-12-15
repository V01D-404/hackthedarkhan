# Darkhan 0032/0033 release bridge

Use this local branch as an independent fallback for the capacity migration. The intended release remains commit `7c2e80420ba1ea6ef875e8a33648f184f5877cd6`. Both branches disable automatic Vercel Git deployment for their own branch.

The bridge keeps the portal available with enrollment disabled in its code. This includes builder and mentor intake, the legacy registration flow and admission review. Event functions that require enrollment approval, including ticket issuance, also stay closed. The approved public target is 100 student seats. The organizer and MCP operational counts use the database ceiling, which is 150 on 0032 and 100 on 0033. New admissions through the bridge are zero in both states. Other authenticated operations retain their existing controls.

## Cutover and fallback

1. Confirm the original Vercel project's production branch and Root Directory, the exact Supabase project and journal, and a usable backup. Keep enrollment closed. Verify the existing accepted count is at most 100 before the migration. If it exceeds 100, stop and obtain an owner decision on existing admissions.
2. Stage the bridge and the strict release independently in the original project, recording their immutable deployment IDs. Keep preview builds restricted to their isolated database. Verify both build revisions, exact branch suppression rules, portal mode, and closed intake. Identify the pre-cutover production deployment. Retain the bridge deployment for rollback.
3. With production still at 0032, switch traffic to the approved bridge. Confirm health, closed enrollment, and the expected operational ceiling of 150. Restore the prior deployment if the bridge fails here, before applying any migration.
4. On separate owner approval, apply only 0033 with the normal transactional migrator. Keep the bridge serving. Verify its health, closed intake, the approved venue, the new operational ceiling of 100, and the preserved records. Check the strict release against 0033 before moving traffic.
5. Switch traffic to the strict release. Monitor health, denied-workspace handling and closed enrollment. If the release fails, switch traffic back to the retained bridge on the same 0033 database. Check health, cap 100 and closed intake. Keep the migration and post-cutover writes. The pre-bridge application requires 0032 and is unsuitable after 0033.

The compatibility check matches PostgreSQL's rendered, validated constraints. A server version that renders them differently fails closed. Rehearse on the target PostgreSQL major before promotion.

## Local proof

In separate worktrees, compile both the bridge and the strict release in portal mode (`NEXT_PUBLIC_HTD_2027=1`). Run `node --import tsx scripts/test-release-bridge.cjs <checkpoint-worktree>` against a fresh native PostgreSQL database on loopback port 55637 with the synthetic `fixture_release` database user and a temporary password supplied through `HTD_QA_ONLY_PASSWORD`. The rehearsal requires an empty database and a clean environment. It applies through 0032, adds synthetic fixtures, and exercises both compiled applications across forward migration and application rollback. Its final negative test intentionally alters a disposable constraint. Discard that test database.
