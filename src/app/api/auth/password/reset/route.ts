import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { hashPassword, signToken } from '@/lib/auth';
import { findUserByEmail, passwordProblem, sessionUser } from '@/lib/accountRules';
import { checkCode, normalizeEmail } from '@/lib/emailCodes';

// POST /api/auth/password/reset - { email, code, password } sets a new password and signs out other sessions
export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => ({}));
    const email = normalizeEmail(body.email);
    if (!email) return NextResponse.json({ error: 'Start again from Forgot password.' }, { status: 400 });
    const pwProblem = passwordProblem(body.password);
    if (pwProblem) return NextResponse.json({ error: pwProblem, field: 'password' }, { status: 400 });

    const result = await checkCode(email, 'RESET', body.code);
    if (!result.ok) return NextResponse.json({ error: result.error, field: 'code' }, { status: 400 });

    const user = await findUserByEmail(email);
    if (!user) return NextResponse.json({ error: 'This code has expired. Ask for a new one.' }, { status: 400 });

    const updated = await prisma.user.update({
      where: { id: user.id },
      // The code proved the email, so mark it verified too.
      data: { password: await hashPassword(body.password), passwordChangedAt: new Date(), emailVerifiedAt: user.emailVerifiedAt ?? new Date() },
    });
    const token = signToken({ userId: updated.id, username: updated.username });
    return NextResponse.json({ token, user: sessionUser(updated) });
  } catch (error) {
    console.error('Reset password error:', error);
    return NextResponse.json({ error: 'Something went wrong. Try again.' }, { status: 500 });
  }
}
