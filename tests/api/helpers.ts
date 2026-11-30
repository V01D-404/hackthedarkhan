import { expect, request, type APIRequestContext } from '@playwright/test';
import { LIVE_URL, TEST_ENV } from '../../playwright.config';

export const FIX = (local: string) => `${local}@fixtures.htd.test`;
export const ADMIN = { email: TEST_ENV.ADMIN_EMAIL, password: TEST_ENV.ADMIN_PASSWORD };

export interface Api {
  ctx: APIRequestContext;
  state: () => Promise<any>; // eslint-disable-line @typescript-eslint/no-explicit-any
  act: (type: string, payload?: unknown) => Promise<{ status: number; body: any }>; // eslint-disable-line @typescript-eslint/no-explicit-any
}

export async function anon(): Promise<Api> {
  const ctx = await request.newContext({ baseURL: LIVE_URL });
  return {
    ctx,
    state: async () => (await ctx.get('/api/state')).json(),
    act: async (type, payload) => {
      const res = await ctx.post('/api/actions', { data: { type, payload: payload ?? {} } });
      return { status: res.status(), body: await res.json() };
    },
  };
}

export async function signIn(email: string, password = TEST_ENV.FIXTURE_PASSWORD): Promise<Api> {
  const api = await anon();
  const res = await api.ctx.post('/api/auth/login', { data: { email, password } });
  expect(res.status(), `login ${email}: ${await res.text()}`).toBe(200);
  return api;
}

/** Latest queued email for an address (admins can read the outbox while no provider is configured). */
export async function lastMailLink(to: string): Promise<string> {
  const admin = await signIn(ADMIN.email, ADMIN.password);
  const { outbox } = await (await admin.ctx.get('/api/admin/outbox')).json();
  const mail = outbox.find((m: { to: string }) => m.to === to);
  expect(mail, `mail for ${to}`).toBeTruthy();
  const token = /token=([\w-]+)/.exec(mail.body)?.[1];
  expect(token).toBeTruthy();
  return token!;
}

export const appByName = (state: any, name: string) => state.applicants.find((a: { displayName: string }) => a.displayName === name); // eslint-disable-line @typescript-eslint/no-explicit-any

/** A complete, synthetic registration detail block (no real person). */
export const DETAIL = {
  legalName: 'Synthetic Tester', phone: '+976 99000000', education: 'university', organization: 'Synthetic University', grade: '',
  province: 'Darkhan-Uul', city: 'Darkhan', travel: 'local', transport: '', arrival: '', departure: '', travelHelp: false,
  interests: ['education'], teamCode: '', eventDayMatching: true, foodPreference: 'standard', tshirtSize: 'M',
  mediaConsent: false, expoPermission: true, crossBorderConsent: true, privacyConsent: true,
  allergies: 'synthetic-peanut', dietary: '', accessibility: '', comfort: '',
  emergencyName: 'Synthetic Contact', emergencyPhone: '+976 99000001', emergencyRelation: 'parent', minorArrangement: '',
  guardianRelation: '', guardianEmail: '',
};
