# Architecture

One Next.js deployment and one production PostgreSQL database currently serve the 2027 event. The App Router uses server-side handlers, Drizzle and a restricted database login. Existing HTML routes and legacy APIs remain compatible. The versioned API starts with health and session identity. Approved portal hosts can use same-origin API routes.

`src/server/portal-hosts.ts` owns the host registry and role eligibility. `src/proxy.live.ts` manages routing. `src/server/auth` owns identity, and `src/server/db/schema.ts` and `drizzle/` own data. Frontend pages, visual code and product navigation belong to Claude Code. Coordinate changes to the public URL catalog, login return behavior and shared response types through the integration contract.

The current domain model still uses a canonical 2027 event ID. Organization tenancy and event-scoped role assignment require a follow-up schema and a gradual migration of existing reads and actions.
