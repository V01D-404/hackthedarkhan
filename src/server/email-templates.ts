// Transactional email in the HACK THE DARKHAN look: orange, white and black, the supplied mark (inline
// image, cid:htd-mark), one headline, one button. Table layout and inline styles for mail clients.
import { LOGO_CID, type Mail } from './email';

type Locale = 'mn' | 'en';

const ORANGE = '#f04416';
const BLACK = '#161514';
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function layout(o: { locale: Locale; preheader: string; title: string; line: string; button: string; url: string; note: string }) {
  const font = "'Helvetica Neue',Helvetica,Arial,sans-serif";
  return `<!doctype html>
<html lang="${o.locale}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light only">
<title>${esc(o.title)}</title>
</head>
<body style="margin:0;padding:0;background:#f4f1ea;">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:#f4f1ea;">${esc(o.preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#f4f1ea;">
<tr><td align="center" style="padding:32px 16px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:520px;background:#ffffff;border:2px solid ${BLACK};">
<tr><td style="height:8px;background:${ORANGE};font-size:0;line-height:0;">&nbsp;</td></tr>
<tr><td style="padding:36px 36px 0 36px;">
<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
<td style="vertical-align:middle;"><img src="cid:${LOGO_CID}" width="44" height="43" alt="" style="display:block;border:0;"></td>
<td style="vertical-align:middle;padding-left:12px;font-family:${font};font-size:15px;line-height:16px;font-weight:800;letter-spacing:0.02em;color:${BLACK};">HACK THE<br>DARKHAN <span style="color:${ORANGE};">27</span></td>
</tr></table>
</td></tr>
<tr><td style="padding:40px 36px 0 36px;font-family:${font};font-size:32px;line-height:34px;font-weight:800;letter-spacing:-0.01em;color:${BLACK};">${esc(o.title)}</td></tr>
<tr><td style="padding:14px 36px 0 36px;font-family:${font};font-size:16px;line-height:24px;color:#3d3a36;">${esc(o.line)}</td></tr>
<tr><td style="padding:28px 36px 0 36px;">
<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
<td bgcolor="${ORANGE}" style="background:${ORANGE};border:2px solid ${BLACK};">
<a href="${esc(o.url)}" target="_blank" style="display:inline-block;padding:15px 28px;font-family:${font};font-size:16px;line-height:18px;font-weight:700;color:${BLACK};text-decoration:none;">${esc(o.button)}&nbsp;&rarr;</a>
</td></tr></table>
</td></tr>
<tr><td style="padding:28px 36px 36px 36px;font-family:${font};font-size:13px;line-height:20px;color:#6f6a63;">${esc(o.note)}<br><a href="${esc(o.url)}" target="_blank" style="color:#6f6a63;word-break:break-all;">${esc(o.url)}</a></td></tr>
<tr><td style="padding:14px 36px;background:${BLACK};font-family:${font};font-size:11px;line-height:16px;letter-spacing:0.08em;color:#ffffff;">BUILD. INVENT. MAKE IT REAL.</td></tr>
</table>
</td></tr>
</table>
</body>
</html>`;
}

export function verificationLink(appUrl: string, token: string, production: boolean): string {
  const app = new URL(appUrl);
  // Keep preview and local links on their own host. The legacy production alias
  // is still used by other features, so canonicalize only verification links.
  const origin = production && app.hostname === 'hackthedarkhan.vercel.app'
    ? 'https://www.hackthedarkhan.xyz'
    : app.origin;
  const link = new URL('/verify', origin);
  link.searchParams.set('token', token);
  return link.href;
}

export function verificationMail(to: string, url: string, locale: Locale): Mail {
  const mn = locale === 'mn';
  const title = mn ? 'Имэйлээ баталгаажуулна уу' : 'Verify your email';
  const line = mn
    ? 'Hack the Darkhan 27-д үүсгэсэн аккаунтаа идэвхжүүлэхийн тулд энэ холбоосоор орно уу:'
    : 'To activate the account you created for Hack the Darkhan 27, open this link:';
  const note = mn
    ? 'Холбоос 24 цаг хүчинтэй. Хэрэв та бүртгүүлээгүй бол энэ имэйлийг үл тооно уу.'
    : 'This link expires in 24 hours. If you did not create an account, you can ignore this email.';
  return {
    to,
    subject: mn ? 'Hack the Darkhan 27: Имэйл баталгаажуулах' : 'Hack the Darkhan 27: Verify your email',
    text: `${title}\n\n${line}\n${url}\n\n${note}`,
  };
}

export function resetMail(to: string, url: string, locale: Locale): Mail {
  const mn = locale === 'mn';
  const title = mn ? 'Нууц үгээ шинэчлэх' : 'Reset your password';
  const line = mn ? 'Шинэ нууц үг тохируулахын тулд доорх товчийг дарна уу. Та хүсээгүй бол энэ имэйлийг орхино уу.' : 'Choose a new password with the button below. If you did not ask for this, ignore this email.';
  const button = mn ? 'Нууц үг шинэчлэх' : 'Reset Password';
  const note = mn ? 'Холбоос 1 цаг хүчинтэй. Товч ажиллахгүй бол:' : 'The link is valid for 1 hour. If the button does not work:';
  return {
    to,
    subject: mn ? 'HACK THE DARKHAN 27 — нууц үг шинэчлэх' : 'HACK THE DARKHAN 27 — reset your password',
    text: `${title}\n\n${line}\n${url}\n\n${mn ? 'Холбоос 1 цаг хүчинтэй.' : 'The link is valid for 1 hour.'}`,
    html: layout({ locale, preheader: line, title, line, button, url, note }),
  };
}

/** Generic one-button notice (guardian consent links, founder invitations). Texts are given by the caller. */
export function noticeMail(to: string, locale: Locale, o: { subject: string; title: string; line: string; button: string; url: string; note: string }): Mail {
  return {
    to,
    subject: o.subject,
    text: `${o.title}\n\n${o.line}\n${o.url}\n\n${o.note}`,
    html: layout({ locale, preheader: o.line, title: o.title, line: o.line, button: o.button, url: o.url, note: o.note }),
  };
}
