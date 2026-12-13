import { NextResponse } from 'next/server';
import { randomUUID } from 'crypto';
import prisma from '@/lib/prisma';
import { getAuthenticatedUser } from '@/lib/auth';
import { PLANS, isPlanId } from '@/lib/shop';
import { createOrder, razorpayEnabled } from '@/lib/razorpay';

/** POST /api/premium/checkout { plan } - creates a Razorpay order for an Ascend plan. */
export async function POST(req: Request) {
  const auth = await getAuthenticatedUser(req);
  if (!auth) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (!razorpayEnabled()) return NextResponse.json({ error: 'Payments are not switched on yet' }, { status: 503 });
  const body = await req.json().catch(() => ({}));
  if (!isPlanId(body?.plan)) return NextResponse.json({ error: 'Choose a plan' }, { status: 400 });
  const plan = PLANS[body.plan as keyof typeof PLANS];
  try {
    const order = await createOrder(plan.amount, `asc_${randomUUID().slice(0, 30)}`, { userId: auth.userId, plan: plan.id });
    await prisma.payment.create({ data: { userId: auth.userId, provider: 'RAZORPAY', orderId: order.id, plan: plan.id, amount: plan.amount } });
    return NextResponse.json({ orderId: order.id, amount: order.amount, currency: order.currency, key: process.env.RAZORPAY_KEY_ID, plan: plan.id, name: plan.name });
  } catch (e) {
    console.error('Checkout failed', e);
    return NextResponse.json({ error: (e as Error).message || 'Could not start the payment' }, { status: 502 });
  }
}
