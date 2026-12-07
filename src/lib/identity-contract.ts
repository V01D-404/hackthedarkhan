export interface IdentityResponse {
  ok: true;
  user: {
    id: string;
    displayName: string;
    emailVerified: boolean;
    roles: readonly string[];
    mfa: { enabled: boolean; passed: boolean; staffPending: boolean };
  };
}
