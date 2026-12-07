// Outgoing mail. Every message is recorded in email_outbox, then delivered through the configured
// transport: SMTP (SMTP_HOST…) first, otherwise the Resend HTTP API (RESEND_API_KEY). With neither
// configured nothing is delivered and the row says so (transport "none") — delivery is never simulated.
import { hosted } from './access-policy';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { eq } from 'drizzle-orm';
import { getDb, schema } from './db/client';
import { env } from './env';

export type Transport = 'smtp' | 'resend' | 'none';
export const LOGO_CID = 'htd-mark';

export function emailTransport(): Transport {
  const e = env();
  if (e.SMTP_HOST && e.SMTP_USER && e.SMTP_PASS) return 'smtp';
  if (e.RESEND_API_KEY) return 'resend';
  return 'none';
}

let logo: Promise<Buffer | null> | null = null;
const loadLogo = () => (logo ??= readFile(path.join(process.cwd(), 'public', 'brand', 'email_mark.png')).catch(() => null));

export interface Mail {
  to: string;
  subject: string;
  /** Plain-text part (also what is stored in the outbox). */
  text: string;
  /** HTML part; may reference the logo as cid:htd-mark. */
  html?: string;
}

export type DeliveryOutcome = 'sent' | 'rejected' | 'retry' | 'uncertain';
interface DeliveryOptions {
  idempotencyKey: string;
  transport: 'smtp' | 'resend';
}

export async function sendEmail(mail: Mail, options?: DeliveryOptions): Promise<{ sent: boolean; transport: Transport; outcome?: DeliveryOutcome }> {
  const db = await getDb();
  const transport = emailTransport();
  if (options && options.transport !== transport) return { sent: false, transport, outcome: 'retry' };
  const [row] = await db.insert(schema.emailOutbox).values({ toEmail: mail.to, subject: mail.subject, body: hosted() ? '[body omitted in hosted mode]' : mail.text, transport }).returning({ id: schema.emailOutbox.id });
  if (transport === 'none') return { sent: false, transport };
  const e = env();
  let status: number | undefined;
  try {
    const png = mail.html ? await loadLogo() : null;
    if (transport === 'smtp') {
      const { createTransport } = await import('nodemailer');
      const smtp = createTransport({ host: e.SMTP_HOST, port: e.SMTP_PORT, secure: e.SMTP_PORT === 465, auth: { user: e.SMTP_USER, pass: e.SMTP_PASS },
        ...(options ? { requireTLS: true, connectionTimeout: 6500, greetingTimeout: 9000, socketTimeout: 9000 } : {}),
      });
      await smtp.sendMail({
        from: e.EMAIL_FROM,
        to: mail.to,
        subject: mail.subject,
        text: mail.text,
        html: mail.html,
        attachments: png ? [{ filename: 'hack-the-darkhan.png', content: png, cid: LOGO_CID, contentType: 'image/png' }] : undefined,
      });
    } else {
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: { authorization: `Bearer ${e.RESEND_API_KEY}`, 'content-type': 'application/json',
          ...(options ? { 'Idempotency-Key': options.idempotencyKey } : {}) },
        ...(options ? { signal: AbortSignal.timeout(9000) } : {}),
        body: JSON.stringify({
          from: e.EMAIL_FROM,
          to: [mail.to],
          subject: mail.subject,
          text: mail.text,
          html: mail.html,
          attachments: png ? [{ filename: 'hack-the-darkhan.png', content: png.toString('base64'), content_id: LOGO_CID, content_type: 'image/png' }] : undefined,
        }),
      });
      if (!res.ok) { status = res.status; throw new Error('provider rejected message'); }
    }
    await db.update(schema.emailOutbox).set({ sentAt: new Date() }).where(eq(schema.emailOutbox.id, row.id));
    return { sent: true, transport, outcome: 'sent' };
  } catch (err) {
    const responseCode = (err as { responseCode?: unknown } | null)?.responseCode;
    status ??= typeof responseCode === 'number' ? responseCode : undefined;
    const outcome: DeliveryOutcome = transport === 'smtp'
      ? status === undefined ? 'uncertain' : status >= 400 && status < 500 ? 'retry' : status >= 500 ? 'rejected' : 'uncertain'
      : status === undefined || status === 429 || status >= 500 ? 'retry' : 'rejected';
    console.error('[email]', transport, outcome, status);
    await db.update(schema.emailOutbox).set({ error: status ? `${outcome}:${status}` : outcome }).where(eq(schema.emailOutbox.id, row.id));
    return { sent: false, transport, outcome };
  }
}
