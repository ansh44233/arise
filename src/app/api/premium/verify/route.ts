import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { getAuthenticatedUser } from '@/lib/auth';
import { PLANS, extendPremium, isPlanId } from '@/lib/shop';
import { verifySignature } from '@/lib/razorpay';

/** POST /api/premium/verify { orderId, paymentId, signature } - confirms a Razorpay payment and starts Ascend. */
export async function POST(req: Request) {
  const auth = await getAuthenticatedUser(req);
  if (!auth) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const body = await req.json().catch(() => ({}));
  const { orderId, paymentId, signature } = body || {};
  if (typeof orderId !== 'string' || typeof paymentId !== 'string' || typeof signature !== 'string') {
    return NextResponse.json({ error: 'Missing payment details' }, { status: 400 });
  }
  const payment = await prisma.payment.findUnique({ where: { orderId } });
  if (!payment || payment.userId !== auth.userId) return NextResponse.json({ error: 'Payment not found' }, { status: 404 });
  if (payment.status === 'PAID') return NextResponse.json({ ok: true, premiumUntil: auth.user.premiumUntil });
  if (!verifySignature(orderId, paymentId, signature)) {
    await prisma.payment.update({ where: { orderId }, data: { status: 'FAILED', paymentId } });
    return NextResponse.json({ error: 'The payment could not be verified' }, { status: 400 });
  }
  if (!isPlanId(payment.plan)) return NextResponse.json({ error: 'Unknown plan' }, { status: 400 });
  const until = extendPremium(auth.user.premiumUntil, PLANS[payment.plan].days, new Date());
  // Marks the payment paid only once, so a retried request cannot add the days twice.
  const marked = await prisma.payment.updateMany({ where: { orderId, status: { not: 'PAID' } }, data: { status: 'PAID', paymentId, paidAt: new Date() } });
  if (marked.count === 1) await prisma.user.update({ where: { id: auth.userId }, data: { premiumUntil: until } });
  const user = await prisma.user.findUnique({ where: { id: auth.userId }, select: { premiumUntil: true } });
  return NextResponse.json({ ok: true, premiumUntil: user?.premiumUntil });
}
