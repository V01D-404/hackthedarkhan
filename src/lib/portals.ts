// Canonical, finite host/path registry. Never construct a destination from an untrusted host.
export const PORTALS_ENABLED = process.env.NEXT_PUBLIC_HTD_PORTALS === '1' && process.env.NEXT_PUBLIC_APP_MODE !== 'demo';
export const PORTAL_DOMAIN = 'hackthedarkhan.xyz';
export const LEGACY_HOST = 'hackthedarkhan.vercel.app';
export const PORTALS = {
  public: { host: 'www.hackthedarkhan.xyz', home: '/' },
  participant: { host: 'app.hackthedarkhan.xyz', home: '/workspace' },
  judge: { host: 'judge.hackthedarkhan.xyz', home: '/judge' },
  organization: { host: 'organization.hackthedarkhan.xyz', home: '/organizer' },
  auth: { host: 'login.hackthedarkhan.xyz', home: '/login' },
  admin: { host: 'admin.hackthedarkhan.xyz', home: '/admin' },
  live: { host: 'live.hackthedarkhan.xyz', home: '/stage' },
} as const;
export type Portal = keyof typeof PORTALS;

export const PORTAL_PREFIXES: ReadonlyArray<readonly [Portal, string]> = [
  ['participant', '/workspace'], ['participant', '/builder'], ['participant', '/apply'],
  ['organization', '/organizer'], ['organization', '/crew'],
  ['judge', '/judge'], ['admin', '/admin'], ['live', '/stage'],
  ['auth', '/login'], ['auth', '/register'], ['auth', '/forgot'], ['auth', '/reset'], ['auth', '/verify'], ['auth', '/account'],
  ['public', '/about'], ['public', '/tracks'], ['public', '/schedule'], ['public', '/projects'], ['public', '/faq'],
  ['public', '/guardian'], ['public', '/certificates'],
];

export function portalForHost(host: string): Portal | undefined {
  const canonical = host.toLowerCase();
  if (canonical === PORTAL_DOMAIN) return 'public';
  return (Object.keys(PORTALS) as Portal[]).find((p) => PORTALS[p].host === canonical);
}
export function portalForPath(path: string): Portal | undefined {
  if (!path.startsWith('/') || path.startsWith('//') || /[\\\u0000-\u001f\u007f]/.test(path)) return undefined;
  const u = new URL(path, 'https://internal.invalid');
  if (u.origin !== 'https://internal.invalid') return undefined;
  if (u.pathname === '/') return 'public';
  return PORTAL_PREFIXES.find(([, prefix]) => u.pathname === prefix || u.pathname.startsWith(prefix + '/'))?.[0];
}

/** Preserve local and preview behavior; cross-origin destinations are fixed HTTPS hosts only. */
export function portalHref(path: string, host: string, enabled = PORTALS_ENABLED): string {
  if (!enabled || (!portalForHost(host) && host !== LEGACY_HOST)) return path;
  const portal = portalForPath(path);
  if (!portal) return path;
  const destination = PORTALS[portal].host;
  return destination === host ? path : 'https://' + destination + path;
}

export function roleHome(roles: readonly string[]): string {
  if (roles.includes('admin')) return '/admin';
  if (roles.includes('organizer')) return '/organizer';
  if (roles.includes('judge')) return '/judge';
  if (roles.includes('crew')) return '/crew/check-in';
  return '/workspace';
}

export function hostRedirects() {
  const hosts = [...Object.values(PORTALS).map((p) => p.host), PORTAL_DOMAIN, LEGACY_HOST];
  const rule = (host: string, source: string, destination: string) => ({
    source, destination, permanent: false,
    has: [{ type: 'host' as const, value: host.replaceAll('.', '\\.') }],
  });
  return [
    ...Object.entries(PORTALS).filter(([key]) => key !== 'public').map(([, p]) => rule(p.host, '/', p.home)),
    ...PORTAL_PREFIXES.flatMap(([portal, prefix]) =>
      hosts.filter((host) => host !== PORTALS[portal].host).map((host) =>
        rule(host, prefix + '/:path*', 'https://' + PORTALS[portal].host + prefix + '/:path*'))),
  ];
}
