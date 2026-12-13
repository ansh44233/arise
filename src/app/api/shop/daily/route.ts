import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { getAuthenticatedUser } from '@/lib/auth';
import { dailyReward, isPremium } from '@/lib/shop';
import { utcDay } from '@/lib/progression';

/** POST /api/shop/daily - claims today's Shards once per UTC day. */
export async function POST(req: Request) {
  const auth = await getAuthenticatedUser(req);
  if (!auth) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const today = utcDay(new Date());
  const reward = dailyReward(auth.user.dailyDay, auth.user.dailyStreak, today, isPremium(auth.user.premiumUntil, new Date()));
  if (!reward) return NextResponse.json({ error: 'Already claimed today. Come back tomorrow.' }, { status: 409 });
  // The dailyDay condition makes a double click claim only once.
  const done = await prisma.user.updateMany({
    where: { id: auth.userId, OR: [{ dailyDay: null }, { dailyDay: { not: today } }] },
    data: { shards: { increment: reward.amount }, dailyDay: today, dailyStreak: reward.streak },
  });
  if (done.count === 0) return NextResponse.json({ error: 'Already claimed today. Come back tomorrow.' }, { status: 409 });
  const user = await prisma.user.findUnique({ where: { id: auth.userId }, select: { shards: true } });
  return NextResponse.json({ ok: true, amount: reward.amount, streak: reward.streak, shards: user?.shards ?? 0 });
}
