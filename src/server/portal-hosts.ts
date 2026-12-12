import type { Role } from './db/schema';

export const PUBLIC_HOST = 'hackthedarkhan.xyz';
export const WWW_HOST = 'www.' + PUBLIC_HOST;
export const ORG_COMPAT_HOST = 'organization.' + PUBLIC_HOST;
export const LOGIN_HOST = 'login.hackthedarkhan.xyz';
export const API_HOST = 'api.hackthedarkhan.xyz';
export const STATUS_HOST = 'status.hackthedarkhan.xyz';
export const LIVE_HOST = 'live.hackthedarkhan.xyz';
const LEGACY_HOST = 'hackthedarkhan.vercel.app';

// Home paths use existing workspace entry points. Claude Code owns the pages.
export const WORKSPACES = {
  'app.hackthedarkhan.xyz': '/workspace',
  'admin.hackthedarkhan.xyz': '/organizer/control',
  'org.hackthedarkhan.xyz': '/organizer',
  'judge.hackthedarkhan.xyz': '/judge',
  'mentor.hackthedarkhan.xyz':'/event',
  'sponsor.hackthedarkhan.xyz':'/event',
  'checkin.hackthedarkhan.xyz':'/event',
} as const;

export type WorkspaceHost = keyof typeof WORKSPACES;
export const WORKSPACE_ROLES: Record<WorkspaceHost, readonly Role[]> = {
  'app.hackthedarkhan.xyz': ['applicant', 'builder'],
  'admin.hackthedarkhan.xyz': ['admin'],
  'org.hackthedarkhan.xyz': ['organizer'],
  'judge.hackthedarkhan.xyz': ['judge'],
  'mentor.hackthedarkhan.xyz': [],
  'sponsor.hackthedarkhan.xyz': [],
  'checkin.hackthedarkhan.xyz': [],
};
export const workspaceHost = (host: string): host is WorkspaceHost => Object.hasOwn(WORKSPACES, host);
export const portalRoutingEnabled = () => process.env.HTD_PORTAL_ROUTING === '1';

export function portalHostAllowed(host: string, deploymentHosts: readonly (string | undefined)[]) {
  return workspaceHost(host) || [PUBLIC_HOST, WWW_HOST, ORG_COMPAT_HOST, LEGACY_HOST, LOGIN_HOST, API_HOST, STATUS_HOST, LIVE_HOST].includes(host)
    || deploymentHosts.some((deploymentHost) => !!deploymentHost && deploymentHost === host);
}
