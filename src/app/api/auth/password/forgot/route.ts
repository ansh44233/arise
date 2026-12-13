import { NextResponse } from 'next/server';
import { findUserByEmail } from '@/lib/accountRules';
import { issueCode, normalizeEmail, sendCooldown } from '@/lib/emailCodes';
import { codeEmail, mailEnabled, sendMail } from '@/lib/mailer';

// POST /api/auth/password/forgot - { email } sends a reset code if an account uses that email.
// The answer is the same either way, so nobody can test which emails have accounts.
export async function POST(req: Request) {
  try {
    if (!mailEnabled()) {
      return NextResponse.json({ error: 'Password reset by email is not set up on this server yet. Ask the admin.' }, { status: 503 });
    }
    const body = await req.json().catch(() => ({}));
    const email = normalizeEmail(body.email);
    if (!email) return NextResponse.json({ error: 'Enter the email of your account.' }, { status: 400 });

    const wait = await sendCooldown(email, 'RESET');
    if (wait > 0) return NextResponse.json({ error: `Wait ${wait}s before asking for another code.`, resendIn: wait }, { status: 429 });

    const user = await findUserByEmail(email);
    if (user) {
      const code = await issueCode(email, 'RESET');
      sendMail(user.email, codeEmail('RESET', code, user.username)).catch(err => console.error('Reset email failed:', err));
    }
    return NextResponse.json({ sent: true, email, resendIn: 60 });
  } catch (error) {
    console.error('Forgot password error:', error);
    return NextResponse.json({ error: 'Something went wrong. Try again.' }, { status: 500 });
  }
}
