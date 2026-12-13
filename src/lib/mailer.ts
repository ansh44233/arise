import nodemailer, { type Transporter } from 'nodemailer';

/**
 * Email over SMTP. Free setup: a Gmail account with 2-step verification and an app password
 * (SMTP_HOST=smtp.gmail.com, SMTP_PORT=465, SMTP_USER=you@gmail.com, SMTP_PASS=<16-letter app password>).
 * Gmail sends up to about 500 emails a day this way.
 */
export function mailEnabled(): boolean {
  return Boolean(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS);
}

let transporter: Transporter | null = null;
function getTransport(): Transporter {
  if (!transporter) {
    const port = Number(process.env.SMTP_PORT || 465);
    transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port,
      secure: port === 465,
      auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
      pool: true,
      maxConnections: 2,
    });
  }
  return transporter;
}

const APP_NAME = process.env.APP_NAME || 'Arise';

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
}

/** HTML + text email carrying a 6-digit code. */
export function codeEmail(kind: 'SIGNUP' | 'RESET', code: string, name: string) {
  const heading = kind === 'SIGNUP' ? 'Confirm your email' : 'Reset your password';
  const line = kind === 'SIGNUP'
    ? `Welcome to Veyra, ${name}. Enter this code to finish creating your ${APP_NAME} account.`
    : `Someone asked to reset the password of the ${APP_NAME} account for this email. Enter this code to choose a new password.`;
  const after = kind === 'SIGNUP'
    ? 'If you did not sign up, ignore this email.'
    : 'If this was not you, ignore this email. Your password stays the same.';
  const subject = kind === 'SIGNUP' ? `${code} is your ${APP_NAME} code` : `${code} is your ${APP_NAME} password reset code`;
  const text = `${heading}\n\n${line}\n\n${code}\n\nThe code works for 10 minutes.\n${after}`;
  const html = `<!doctype html><html><body style="margin:0;background:#0a0d1f;font-family:Segoe UI,Helvetica,Arial,sans-serif;color:#eceffd">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#0a0d1f;padding:32px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;background:#121734;border:1px solid #6b5a35;border-radius:16px">
<tr><td style="padding:28px 28px 8px;font-family:Georgia,serif;font-size:22px;letter-spacing:2px;color:#d9b56a">${escapeHtml(APP_NAME.toUpperCase())}</td></tr>
<tr><td style="padding:8px 28px 0;font-size:20px;font-weight:700">${escapeHtml(heading)}</td></tr>
<tr><td style="padding:10px 28px 0;font-size:15px;line-height:1.5;color:#a3abd6">${escapeHtml(line)}</td></tr>
<tr><td align="center" style="padding:24px 28px"><div style="display:inline-block;padding:14px 24px;border-radius:12px;background:#0a0d1f;border:1px solid #d9b56a;font-size:32px;letter-spacing:10px;font-weight:800;color:#eceffd">${code}</div></td></tr>
<tr><td style="padding:0 28px 28px;font-size:13px;line-height:1.5;color:#a3abd6">The code works for 10 minutes. ${escapeHtml(after)}</td></tr>
</table></td></tr></table></body></html>`;
  return { subject, text, html };
}

export async function sendMail(to: string, msg: { subject: string; text: string; html: string }): Promise<void> {
  const from = process.env.MAIL_FROM || `${APP_NAME} <${process.env.SMTP_USER}>`;
  await getTransport().sendMail({ from, to, ...msg });
}
