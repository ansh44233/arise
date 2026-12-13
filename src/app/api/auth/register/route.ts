import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { hashPassword, signToken } from '@/lib/auth';
import { cleanUsername, findUserByEmail, passwordProblem, sessionUser, usernameTaken } from '@/lib/accountRules';
import { issueCode, normalizeEmail, sendCooldown } from '@/lib/emailCodes';
import { codeEmail, mailEnabled, sendMail } from '@/lib/mailer';
import { getDefaultAvatar } from '@/lib/defaultAvatar';

/**
 * POST /api/auth/register - { email, username, password }
 * With email set up (SMTP_*), this only sends a 6-digit code; the account is created by /api/auth/register/verify.
 * Without email set up, the account is created right away (local testing).
 */
export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => ({}));
    const email = normalizeEmail(body.email);
    const username = cleanUsername(body.username);
    if (!email) return NextResponse.json({ error: 'Enter a real email address.', field: 'email' }, { status: 400 });
    if (!username) return NextResponse.json({ error: 'Username: 2–32 letters, numbers, _ or . only.', field: 'username' }, { status: 400 });
    const pwProblem = passwordProblem(body.password);
    if (pwProblem) return NextResponse.json({ error: pwProblem, field: 'password' }, { status: 400 });

    if (await findUserByEmail(email)) {
      return NextResponse.json({ error: 'This email already has an account. Log in instead.', field: 'email' }, { status: 409 });
    }
    if (await usernameTaken(username)) {
      return NextResponse.json({ error: `@${username} is taken. Try another.`, field: 'username' }, { status: 409 });
    }

    const passwordHash = await hashPassword(body.password);

    if (mailEnabled()) {
      const wait = await sendCooldown(email, 'SIGNUP');
      if (wait > 0) return NextResponse.json({ error: `Wait ${wait}s before asking for another code.`, resendIn: wait }, { status: 429 });
      const code = await issueCode(email, 'SIGNUP', JSON.stringify({ username, passwordHash }));
      try {
        await sendMail(email, codeEmail('SIGNUP', code, username));
      } catch (err) {
        console.error('Signup email failed:', err);
        return NextResponse.json({ error: 'Could not send the email. Check the address and try again.' }, { status: 502 });
      }
      return NextResponse.json({ needsCode: true, email, resendIn: 60 });
    }

    const user = await prisma.user.create({
      data: { email, username, password: passwordHash, avatarUrl: getDefaultAvatar(username) },
    });
    const token = signToken({ userId: user.id, username: user.username });
    return NextResponse.json({ token, user: sessionUser(user) });
  } catch (error) {
    console.error('Register error:', error);
    return NextResponse.json({ error: 'Something went wrong. Try again.' }, { status: 500 });
  }
}
