import { l } from '@/lib/i18n/core';
import { HttpError } from './http';

export const hosted = () => process.env.VERCEL === '1' || process.env.HTD_HOSTED === '1';

export function accountCreationEnabled() {
  return process.env.HTD_ACCOUNT_CREATION === 'open' || (!hosted() && process.env.HTD_ACCOUNT_CREATION === 'local-test');
}

export function assertAccountCreation() {
  if (!accountCreationEnabled()) {
    throw new HttpError(403, l('Шинэ бүртгэл одоогоор хаалттай байна.', 'Account creation is closed.'), 'signup_closed');
  }
}

export const enrollmentEnabled = () =>
  process.env.HTD_ENROLLMENT === 'open' || (!hosted() && process.env.HTD_ENROLLMENT === 'local-test');

export function staffAllowed(email: string) {
  if (!hosted()) return true;
  return (process.env.HTD_STAFF_EMAILS ?? '').split(',').some((entry) => entry.trim().toLowerCase() === email);
}

/** Staff (crew/judge/organizer/admin) need a TOTP second factor in hosted mode, or when HTD_REQUIRE_MFA=1. */
export const mfaRequired = () => hosted() || process.env.HTD_REQUIRE_MFA === '1';

/** Account creation with a single-use invitation works even while public sign-up is closed (founder testing). */
export const inviteSignupEnabled = () => process.env.HTD_INVITES !== 'off';
