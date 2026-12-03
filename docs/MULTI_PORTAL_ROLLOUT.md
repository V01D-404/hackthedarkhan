# Multi-portal rollout (2026-12-03)

Phase 1: one existing Next.js deployment and PostgreSQL backend, seven canonical hosts, isolated UI navigation and an admin-only route. No database migrations or changes to users, roles, enrollment, event policy or public homepage motion. Separate Vercel projects can consume the same source after this phase is validated; they are not created by this commit.

## Release gate

1. Run existing release checks and the new portal unit tests on the branch. Do not merge/cut over on failed or unknown checks.
2. Attach the six new custom domains to the existing Vercel project and configure the exact CNAME records shown by Vercel in the authoritative external DNS provider. Confirm TLS, DNS and ownership for each. Keep the current apex and www records unchanged. Do not enable the flag with dangling or third-party-controlled subdomains.
3. In Google OAuth provider, allow the exact redirect URI https://login.hackthedarkhan.xyz/api/auth/google-callback. Retain the previous callback for rollback. Confirm email verification and recovery links from existing SMTP/Resend delivery. Ensure any relevant provider domain settings are approved.
4. Configure APP_URL=https://login.hackthedarkhan.xyz and NEXT_PUBLIC_HTD_PORTALS=1 only for the tested production cutover. Keep environment secrets unchanged and server-only. Default/off is backwards compatible with existing local, demo and preview routing. All API calls remain same-origin and server authorization is unchanged.
5. Test every host: root entry, direct deep links, anonymous login, password and Google login, email verification, recovery, participant, judge, organizer, crew and admin role gates, MFA, logout and cross-origin mutation rejection. Confirm existing records and registration flags. Stage and promote only after checks pass.

## Security trade-off and rollback

This phase uses an opt-in Secure, HttpOnly, SameSite=Lax parent-domain session cookie under hackthedarkhan.xyz for first-party portals. It uses the existing database-backed random session token and server-side role checks; no tokens in URLs. This requires every subdomain under the registrable domain to be controlled and trusted. Do not delegate any sibling to untrusted applications; prevent subdomain takeover. Independent trust boundaries should migrate to a single-use authorization code exchange and host-only cookies before such delegation. Existing host-only sessions remain valid on the old application when the feature is off; users may need to sign in again on the new portal domain. The old vercel.app origin cannot share the new cookie. Logout clears the active shared session across the new domain; legacy-origin sessions remain independent.

If problems arise, restore APP_URL and disable NEXT_PUBLIC_HTD_PORTALS, deploy the previous tested build, and remove newly assigned domains if required. Keep data intact. DNS is external, and OAuth and live role E2E validation are mandatory before release.
