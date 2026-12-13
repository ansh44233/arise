import { NextResponse } from 'next/server';
import { getAuthenticatedUser } from '@/lib/auth';
import { getAccess } from '@/lib/shopAccess';
import { PLANS, SHOP_ITEMS, ASCEND_PERKS, dailyReward } from '@/lib/shop';
import { utcDay } from '@/lib/progression';
import { razorpayEnabled } from '@/lib/razorpay';

/** GET /api/shop - wallet, owned items, catalogue, daily reward state and plans. */
export async function GET(req: Request) {
  const auth = await getAuthenticatedUser(req);
  if (!auth) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const access = await getAccess(auth.user);
  const next = dailyReward(auth.user.dailyDay, auth.user.dailyStreak, utcDay(new Date()), access.premium);
  return NextResponse.json({
    shards: auth.user.shards,
    owned: access.owned,
    premium: access.premium,
    premiumUntil: auth.user.premiumUntil,
    daily: { available: Boolean(next), amount: next?.amount ?? 0, streak: auth.user.dailyStreak },
    items: SHOP_ITEMS,
    plans: Object.values(PLANS),
    perks: ASCEND_PERKS,
    payments: razorpayEnabled() ? 'razorpay' : 'off',
    razorpayKey: razorpayEnabled() ? process.env.RAZORPAY_KEY_ID : null,
  });
}
