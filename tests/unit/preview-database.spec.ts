import { expect, test } from '@playwright/test';
import { assertPreviewDatabase, verifiedPostgres } from '../../src/server/db/connection';

test('Preview uses only the configured isolated project and retains TLS verification', () => {
  const original = process.env.DATABASE_CA_CERT;
  process.env.DATABASE_CA_CERT = '-----BEGIN CERTIFICATE-----\nfixture\n-----END CERTIFICATE-----';
  const staging = 'stagefixture00000001';
  const production = 'prodfixture000000001';
  const pooler = 'aws-1-ap-northeast-1.pooler.supabase.com';
  const url = (ref: string) => `postgres://htd_preview.${ref}:fixture@${pooler}:5432/postgres`;
  try {
    expect(() => assertPreviewDatabase(url(staging), staging)).not.toThrow();
    expect(() => assertPreviewDatabase(url(production), staging)).toThrow();
    expect(() => assertPreviewDatabase(url(staging), undefined)).toThrow();
    expect(() => assertPreviewDatabase(url(staging).replace(pooler, pooler + '.example.test'), staging)).toThrow();
    expect(verifiedPostgres(url(staging) + '?sslmode=disable').ssl.rejectUnauthorized).toBe(true);
  } finally {
    if (original === undefined) delete process.env.DATABASE_CA_CERT;
    else process.env.DATABASE_CA_CERT = original;
  }
});
