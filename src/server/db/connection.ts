/** node-postgres replaces a supplied TLS object when the connection string contains TLS options. */
export function verifiedPostgres(connectionString: string) {
  const url = new URL(connectionString);
  for (const key of ['ssl', 'sslmode', 'sslcert', 'sslkey', 'sslrootcert']) url.searchParams.delete(key);
  const configured = process.env.DATABASE_CA_CERT;
  const ca = configured && (configured.includes('BEGIN CERTIFICATE') ? configured : Buffer.from(configured, 'base64').toString('utf8'));
  return { connectionString: url.toString(), ssl: { rejectUnauthorized: true, ...(ca ? { ca } : {}) } };
}

/** Preview must bind to the isolated project specified by its deployment configuration. */
export function assertPreviewDatabase(connectionString: string, expectedRef: string | undefined) {
  if (!expectedRef || !/^[a-z0-9]{20}$/.test(expectedRef)) {
    throw new Error('Hosted mode requires HTD_PREVIEW_DATABASE_REF on Vercel Preview.');
  }
  const url = new URL(connectionString);
  const user = decodeURIComponent(url.username);
  const pooler = /^aws-[0-9]+-[a-z0-9-]+\.pooler\.supabase\.com$/.test(url.hostname)
    && user.endsWith('.' + expectedRef);
  const direct = url.hostname === `db.${expectedRef}.supabase.co` && !user.includes('.');
  if (!['postgres:', 'postgresql:'].includes(url.protocol) || url.port !== '5432'
      || url.pathname !== '/postgres' || !(pooler || direct) || !process.env.DATABASE_CA_CERT) {
    throw new Error('Hosted mode requires an isolated Preview database and its trusted CA.');
  }
}
