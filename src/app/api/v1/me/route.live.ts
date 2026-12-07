import type { IdentityResponse } from '@/lib/identity-contract';
import { requireUser } from '@/server/auth/session';
import { handle, json } from '@/server/http';

export const dynamic = 'force-dynamic';

export const GET = handle(async () => {
  const { id, displayName, emailVerified, roles, mfa } = await requireUser();
  const response: IdentityResponse = { ok: true, user: { id, displayName, emailVerified, roles, mfa } };
  return json(response);
});
