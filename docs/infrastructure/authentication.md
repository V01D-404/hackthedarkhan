# Authentication

Existing email/password, verification, recovery, Google OAuth, TOTP and role admission use application accounts backed by PostgreSQL. Switching to Supabase Auth would require an account migration and a review of credential compatibility.

With `HTD_PORTAL_ROUTING=1`, a selected workspace begins at its own `/api/sso/start`. This sets a host-only verifier cookie. The identity host checks the current session, verified email, workspace role and staff MFA state before issuing a 60-second code. The workspace exchanges the code against its verifier cookie in a transaction. The resulting workspace cookie uses the `__Host-` prefix, Secure, HttpOnly, SameSite=Lax and path `/`. The server binds the token to the exact host and the unexpired source session.

Source logout, account suspension and session revocation invalidate derived workspace credentials. The database reevaluates user roles, verification and MFA on each query. Existing login and email verification links on the canonical public origin remain compatible. Google OAuth may run on the identity host once the callback is allowlisted at the provider. Keep the existing callback during the transition.
