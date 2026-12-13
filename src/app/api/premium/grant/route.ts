import { NextResponse } from 'next/server';
import { timingSafeEqual, randomUUID } from 'crypto';
import prisma from '@/lib/prisma';
import { PLANS, extendPremium, isPlanId } from '@/lib/shop';

function adminOk(req: Request): boolean {
  const key = process.env.ADMIN_KEY || '';
  const given = req.headers.get('x-admin-key') || '';
  if (key.length < 16 || given.length !== key.length) return false;
  return timingSafeEqual(Buffer.from(key), Buffer.from(given));
}

/**
 * POST /api/premium/grant { username, plan, note? } with header x-admin-key: ADMIN_KEY
 * For payments taken by hand (UPI, gift, giveaway). Disabled unless ADMIN_KEY (16+ characters) is set.
 */
export async function POST(req: Request) {
  if (!adminOk(req)) return NextResponse.json({ error: 'Not allowed' }, { status: 403 });
  const body = await req.json().catch(() => ({}));
  if (!isPlanId(body?.plan) || typeof body?.username !== 'string') return NextResponse.json({ error: 'Send username and plan (MONTH or YEAR)' }, { status: 400 });
  const user = await prisma.user.findFirst({ where: { username: body.username } });
  if (!user) return NextResponse.json({ error: 'User not found' }, { status: 404 });
  const plan = PLANS[body.plan as keyof typeof PLANS];
  const until = extendPremium(user.premiumUntil, plan.days, new Date());
  await prisma.$transaction([
    prisma.payment.create({ data: { userId: user.id, provider: 'MANUAL', orderId: `manual_${randomUUID()}`, plan: plan.id, amount: 0, status: 'PAID', paidAt: new Date(), paymentId: typeof body.note === 'string' ? body.note.slice(0, 120) : null } }),
    prisma.user.update({ where: { id: user.id }, data: { premiumUntil: until } }),
  ]);
  return NextResponse.json({ ok: true, username: user.username, premiumUntil: until });
}
