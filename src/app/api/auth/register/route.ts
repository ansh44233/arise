import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { hashPassword, signToken } from '@/lib/auth';
import { cleanUsername, findUserByEmail, passwordProblem, sessionUser, usernameTaken } from '@/lib/accountRules';
import { issueCode, normalizeEmail, sendCooldown } from '@/lib/emailCodes';
import { codeEmail, mailEnabled, sendMail } from '@/lib/mailer';

// Palette of accent colors for auto-avatars (Discord-style)
const AVATAR_COLORS = [
  '5865F2', // Discord Blurple
  '57F287', // Green
  'FEE75C', // Yellow
  'EB459E', // Fuchsia
  'ED4245', // Red
  '3BA55C', // Dark Green
  'F47FFF', // Pink
  '00B0F4', // Sky Blue
  'FF7043', // Deep Orange
  '9C27B0', // Purple
];

export function getDefaultAvatar(username: string): string {
  // Hash username to pick a consistent color
  let hash = 0;
  for (let i = 0; i < username.length; i++) {
    hash = username.charCodeAt(i) + ((hash << 5) - hash);
  }
  const color = AVATAR_COLORS[Math.abs(hash) % AVATAR_COLORS.length];
  // DiceBear 9.x Bottts-Neutral: cute robot avatar, unique per username
  return `https://api.dicebear.com/9.x/bottts-neutral/svg?seed=${encodeURIComponent(username)}&backgroundColor=${color}`;
}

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
