import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { comparePassword, getAuthenticatedUser, hashPassword, signToken } from '@/lib/auth';
import { passwordProblem } from '@/lib/accountRules';

// POST /api/auth/password/change - { currentPassword, newPassword }; returns a fresh token, older sessions sign out
export async function POST(req: Request) {
  try {
    const auth = await getAuthenticatedUser(req);
    if (!auth) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    const body = await req.json().catch(() => ({}));
    if (typeof body.currentPassword !== 'string' || !(await comparePassword(body.currentPassword, auth.user.password))) {
      return NextResponse.json({ error: 'Your current password is not right.', field: 'currentPassword' }, { status: 400 });
    }
    const pwProblem = passwordProblem(body.newPassword);
    if (pwProblem) return NextResponse.json({ error: pwProblem, field: 'newPassword' }, { status: 400 });

    await prisma.user.update({
      where: { id: auth.userId },
      data: { password: await hashPassword(body.newPassword), passwordChangedAt: new Date() },
    });
    return NextResponse.json({ token: signToken({ userId: auth.userId, username: auth.username }) });
  } catch (error) {
    console.error('Change password error:', error);
    return NextResponse.json({ error: 'Something went wrong. Try again.' }, { status: 500 });
  }
}
