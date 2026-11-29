/** node-postgres replaces a supplied TLS object when the connection string contains TLS options. */
export function verifiedPostgres(connectionString: string) {
  const url = new URL(connectionString);
  for (const key of ['ssl', 'sslmode', 'sslcert', 'sslkey', 'sslrootcert']) url.searchParams.delete(key);
  const configured = process.env.DATABASE_CA_CERT;
  const ca = configured && (configured.includes('BEGIN CERTIFICATE') ? configured : Buffer.from(configured, 'base64').toString('utf8'));
  return { connectionString: url.toString(), ssl: { rejectUnauthorized: true, ...(ca ? { ca } : {}) } };
}
