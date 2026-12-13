// Consent page for MCP OAuth connections (authorization endpoint UI). Server-side validation and checks only:
// signed-in, verified email, TOTP-verified session and current organizer/admin authority for the event.
import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { McpOAuthConsent } from '@/features/event/mcp-oauth-consent';
import { currentUser } from '@/server/auth/session';
import { HttpError } from '@/server/http';
import { CONSENT_PATH, checkAuthorizeRequest, prepareConsent, serviceOrigin } from '@/server/mcp/oauth';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: 'MCP холболт зөвшөөрөх',
  robots: { index: false, follow: false },
  referrer: 'no-referrer',
};

type Search = Record<string, string | string[] | undefined>;

export default async function Page({ searchParams }: { searchParams: Promise<Search> }) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(await searchParams)) {
    for (const v of Array.isArray(value) ? value : value === undefined ? [] : [value]) params.append(key, v);
  }
  const h = await headers();
  const origin = serviceOrigin({ host: h.get('host'), proto: h.get('x-forwarded-proto') });
  const check = await checkAuthorizeRequest(params, origin);
  if (!check.ok && 'redirect' in check) redirect(check.redirect);
  if (!check.ok) return <McpOAuthConsent view={{ status: 'invalid', message: check.message }} />;

  const user = await currentUser();
  if (!user) redirect('/login?next=' + encodeURIComponent(CONSENT_PATH + '?' + params.toString()));

  const { request } = check;
  const client = {
    name: request.clientName,
    redirectHost: request.redirectHost,
    loopback: request.loopback,
    scope: request.scope,
    resource: request.resource,
    email: user.email,
  };
  const view = await prepareConsent(user, request).catch((err: unknown) => {
    if (err instanceof HttpError) return { status: 'invalid' as const, message: err.msg };
    throw err;
  });
  return <McpOAuthConsent view={view.status === 'invalid' ? view : { ...view, client }} />;
}
