// Validated server environment. Never import this from client components.
import { z } from 'zod';

const schema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  /** PostgreSQL connection string. When absent, an embedded Postgres (PGlite) data folder is used. */
  DATABASE_URL: z.string().url().optional(),
  PGLITE_DIR: z.string().default('.data/pglite'),
  /** Public origin of the site, used in email links and to decide on Secure cookies. */
  APP_URL: z.string().url().default('http://localhost:3000'),
  SESSION_DAYS: z.coerce.number().int().min(1).max(60).default(14),
  /** Email delivery: SMTP (used first when SMTP_HOST is set) or the Resend HTTP API. Without either, nothing is delivered. */
  SMTP_HOST: z.string().optional(),
  SMTP_PORT: z.coerce.number().int().min(1).max(65535).default(465),
  SMTP_USER: z.string().optional(),
  SMTP_PASS: z.string().optional(),
  RESEND_API_KEY: z.string().optional(),
  EMAIL_FROM: z.string().default('HACK THE DARKHAN <no-reply@localhost>'),
  /** Google Sign-In (OAuth 2.0 web client). Both are needed; without them the Google button is not offered. */
  GOOGLE_CLIENT_ID: z.string().optional(),
  GOOGLE_CLIENT_SECRET: z.string().optional(),
  UPLOAD_DIR: z.string().default('.data/uploads'),
  MAX_UPLOAD_MB: z.coerce.number().min(1).max(50).default(8),
});

export type Env = z.infer<typeof schema>;
let cached: Env | null = null;

export function env(): Env {
  if (cached) return cached;
  const parsed = schema.safeParse(process.env);
  if (!parsed.success) {
    // Names only — never print values.
    throw new Error(`Invalid environment: ${parsed.error.issues.map((i) => i.path.join('.')).join(', ')}`);
  }
  cached = parsed.data;
  return cached;
}
