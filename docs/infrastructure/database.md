# Database

Migration 0009 adds `workspace_sessions` with a foreign key to `sessions`, code and token digests, a browser challenge and expiry. It enables RLS and revokes browser grants during migration. Run the permissions script afterward to grant the runtime role access. The application gate must stay off until the new table and privileges have been verified.

Existing identity, staff grants, registrations, auth tokens, storage and all 2027 rows keep their existing schema and data. The production application remains the authorization boundary for its private tables. Keep any future client Realtime tables in their own explicitly reviewed policy design.

Use `DATABASE_MIGRATION_URL` for migration and `DATABASE_URL` for the runtime role. Both hosted connections require verified TLS. Supabase management migration records and Drizzle's migration journal are separate. Use the project's Drizzle procedure so the application journal stays authoritative.

The OS definitions live in `src/server/db/os-schema.ts`. `npm run db:generate` reconstructs the latest migration snapshot locally from the committed schema source, then removes transient complete snapshots. Commit the generated SQL and journal. An uncommitted migration series uses only the local Git directory to keep its generation snapshot. The runtime applies the SQL and journal directly.
