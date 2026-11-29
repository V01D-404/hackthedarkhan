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

export async function sendEmail(mail: Mail): Promise<{ sent: boolean; transport: Transport }> {
  const db = await getDb();
  const transport = emailTransport();
  const [row] = await db.insert(schema.emailOutbox).values({ toEmail: mail.to, subject: mail.subject, body: hosted() ? '[body omitted in hosted mode]' : mail.text, transport }).returning({ id: schema.emailOutbox.id });
  if (transport === 'none') return { sent: false, transport };
  const e = env();
  try {
    const png = mail.html ? await loadLogo() : null;
    if (transport === 'smtp') {
      const { createTransport } = await import('nodemailer');
      const smtp = createTransport({ host: e.SMTP_HOST, port: e.SMTP_PORT, secure: e.SMTP_PORT === 465, auth: { user: e.SMTP_USER, pass: e.SMTP_PASS } });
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
        headers: { authorization: `Bearer ${e.RESEND_API_KEY}`, 'content-type': 'application/json' },
        body: JSON.stringify({
          from: e.EMAIL_FROM,
          to: [mail.to],
          subject: mail.subject,
          text: mail.text,
          html: mail.html,
          attachments: png ? [{ filename: 'hack-the-darkhan.png', content: png.toString('base64'), content_id: LOGO_CID, content_type: 'image/png' }] : undefined,
        }),
      });
      if (!res.ok) throw new Error(`provider status ${res.status}`);
    }
    await db.update(schema.emailOutbox).set({ sentAt: new Date() }).where(eq(schema.emailOutbox.id, row.id));
    return { sent: true, transport };
  } catch (err) {
    // The message only (never credentials); the caller decides what to tell the user.
    const reason = err instanceof Error ? err.message.slice(0, 300) : 'send failed';
    console.error('[email]', transport, reason);
    await db.update(schema.emailOutbox).set({ error: reason }).where(eq(schema.emailOutbox.id, row.id));
    return { sent: false, transport };
  }
}
