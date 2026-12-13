import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { getAuthenticatedUser } from '@/lib/auth';
import { isClassId } from '@/lib/classes';
import { canChangeClass, levelFromXp } from '@/lib/progression';

function summary(user: { className: string | null; onboardedAt: Date | null; xp: number }) {
  return {
    onboarded: Boolean(user.className && user.onboardedAt),
    className: user.className,
    onboardedAt: user.onboardedAt,
    xp: user.xp,
    level: levelFromXp(user.xp),
  };
}

export async function GET(req: Request) {
  const auth = await getAuthenticatedUser(req);
  if (!auth) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  return NextResponse.json(summary(auth.user));
}

export async function POST(req: Request) {
  try {
    const auth = await getAuthenticatedUser(req);
    if (!auth) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await req.json().catch(() => null);
    const className = body?.className;
    if (!isClassId(className)) {
      return NextResponse.json({ error: 'Unknown class' }, { status: 400 });
    }

    const now = new Date();
    if (auth.user.className && auth.user.className !== className && !canChangeClass(auth.user.onboardedAt, now)) {
      return NextResponse.json({ error: 'Your class is locked for 30 days after choosing it' }, { status: 409 });
    }

    const updated = await prisma.user.update({
      where: { id: auth.userId },
      data: {
        className,
        onboardedAt: auth.user.className === className && auth.user.onboardedAt ? auth.user.onboardedAt : now,
      },
    });
    return NextResponse.json(summary(updated));
  } catch (error) {
    console.error('Onboarding error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
