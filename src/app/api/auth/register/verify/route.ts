import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { signToken } from '@/lib/auth';
import { findUserByEmail, sessionUser, usernameTaken } from '@/lib/accountRules';
import { checkCode, normalizeEmail } from '@/lib/emailCodes';
import { getDefaultAvatar } from '@/lib/defaultAvatar';

// POST /api/auth/register/verify - { email, code } creates the account once the code matches
export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => ({}));
    const email = normalizeEmail(body.email);
    if (!email) return NextResponse.json({ error: 'Start again from the sign-up form.' }, { status: 400 });

    const result = await checkCode(email, 'SIGNUP', body.code);
    if (!result.ok) return NextResponse.json({ error: result.error }, { status: 400 });

    const { username, passwordHash } = JSON.parse(result.payload || '{}') as { username?: string; passwordHash?: string };
    if (!username || !passwordHash) return NextResponse.json({ error: 'Start again from the sign-up form.' }, { status: 400 });
    // Someone may have taken the name or email in the last few minutes.
    if (await findUserByEmail(email)) return NextResponse.json({ error: 'This email already has an account. Log in instead.' }, { status: 409 });
    if (await usernameTaken(username)) return NextResponse.json({ error: `@${username} was just taken. Sign up again with another name.` }, { status: 409 });

    const user = await prisma.user.create({
      data: { email, username, password: passwordHash, avatarUrl: getDefaultAvatar(username), emailVerifiedAt: new Date() },
    });
    const token = signToken({ userId: user.id, username: user.username });
    return NextResponse.json({ token, user: sessionUser(user) });
  } catch (error) {
    console.error('Verify signup error:', error);
    return NextResponse.json({ error: 'Something went wrong. Try again.' }, { status: 500 });
  }
}
