// Run with node --import tsx scripts/test-workspace-navigation.cjs.
// Each stub replaces a server boundary. The actual Next.js authorization handler runs for each request.
const assert = require('node:assert/strict');
const { Module } = require('node:module');
const { NextRequest } = require('next/server');

let allowed = false;
let issued = 0;
const user = { id: 'fixture', sessionId: 'fixture-session', emailVerified: true, mfa: { staffPending: false } };
const hosts = require('../src/server/portal-hosts.ts');
const workspace = 'judge.hackthedarkhan.xyz';
const mocks = {
  '@/server/auth/session': { currentUser: async () => user },
  '@/server/auth/workspace-session': { issueHandoff: async () => { issued++; return 'synthetic-code'; } },
  '@/server/darkhan-access': { admits: async () => allowed },
  '@/server/rate-limit': { rateLimit: async () => {} },
  '@/server/portal-hosts': { ...hosts, portalRoutingEnabled: () => true },
  '@/lib/darkhan': { portal: true },
};
const load = Module._load;
let GET;
try {
  Module._load = function (id, ...args) { return mocks[id] ?? load.call(this, id, ...args); };
  ({ GET } = require('../src/app/api/sso/[step]/route.live.ts'));
} finally {
  Module._load = load;
}

async function authorize(navigation = true, challenge = 'a'.repeat(64)) {
  const url = new URL('/api/sso/authorize', 'https://' + hosts.LOGIN_HOST);
  url.search = new URLSearchParams({ workspace, challenge }).toString();
  const headers = { host: hosts.LOGIN_HOST };
  if (navigation) Object.assign(headers, { 'sec-fetch-mode': 'navigate', 'sec-fetch-dest': 'document' });
  return GET(new NextRequest(url, { headers }), { params: Promise.resolve({ step: 'authorize' }) });
}

async function main() {
  const denied = await authorize();
  assert.equal(denied.status, 303);
  assert.equal(denied.headers.get('location'), 'https://' + hosts.LOGIN_HOST + '/event?notice=workspace-denied');
  assert.equal((await authorize(false)).status, 403);
  assert.equal((await authorize(true, 'invalid')).status, 403);
  allowed = true;
  user.emailVerified = false;
  assert.equal((await authorize()).status, 403);
  user.emailVerified = true;
  user.mfa.staffPending = true;
  assert.equal((await authorize()).status, 403);
  assert.equal(issued, 0);
  user.mfa.staffPending = false;
  const approved = await authorize();
  assert.equal(approved.headers.get('location'), 'https://' + workspace + '/api/sso/exchange?code=synthetic-code');
  assert.equal(issued, 1);
  // Render the canonical page with one entitled workspace, the case that normally auto-forwards.
  const choices = { items: [{ space: 'judge', href: '/judge', label: 'Judge', summary: 'Synthetic' }], next: null };
  const selectorMocks = {
    ...mocks,
    'next/headers': { headers: async () => new Headers({ host: hosts.LOGIN_HOST }) },
    'next/navigation': { redirect: location => { throw Error(location); } },
    '@/server/os-management': { withActor: (_user, fn) => fn({}, {}) },
    '@/server/darkhan-workspaces': { workspaceChoices: async () => choices, workspaceHref: () => '/allowed' },
    '@/server/darkhan-access': { allRolesFor: async () => ['judge'] },
    '@/features/event/portal': { Portal: () => null },
    '@/features/event/invite': { CodeEntry: () => null },
    '@/features/event/visuals': { Wordmark: () => null },
    '@/components/motion/sound': { SoundSwitch: () => null },
  };
  let Event;
  try {
    Module._load = function (id, ...args) {
      if (id.endsWith('.css')) return {};
      return selectorMocks[id] ?? load.call(this, id, ...args);
    };
    Event = require('../src/app/event/page.live.tsx').default;
  } finally { Module._load = load; }
  global.React = require('react');
  const render = require('react-dom/server').renderToStaticMarkup;
  const html = render(await Event({ searchParams: Promise.resolve({ notice: 'workspace-denied' }) }));
  assert.match(html, /Танд энэ ажлын талбарт нэвтрэх эрх байхгүй/);
  assert.match(html, /href="\/judge"/);
  await assert.rejects(Event({ searchParams: Promise.resolve({}) }), /allowed/);
  console.log('Allowed and denied navigation, denied API, malformed challenge, email and MFA checks passed.');
}
main().catch(error => { console.error(error); process.exitCode = 1; });
