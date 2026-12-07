# Deployment

GitHub release checks run lint, TypeScript, live/demo builds and Playwright against synthetic data. The infrastructure draft targets `main` from `feat/hackathon-os-infrastructure`. Coordinate the overlap with draft #5 before combining the changes, especially auth and redirect settings.

Use PGlite for local verification and an isolated PostgreSQL environment for hosted staging. Provision separate migration/runtime database credentials and private storage credentials for staging. Confirm that Vercel preview variables resolve solely to that isolated environment before enabling any feature in a preview.

After owner approval and an isolated restore rehearsal, apply 0009, apply and check private grants, validate TLS and callback registrations, then enable `HTD_PORTAL_ROUTING`. Keep the existing production registration and enrollment controls independent of the portal flag. Use a controlled mailbox to verify email receipt. Confirm the production sender and application transport before enabling delivery changes.
