import { NextResponse } from 'next/server';
import { Prisma } from '@prisma/client';
import prisma from '@/lib/prisma';
import { getAuthenticatedUser } from '@/lib/auth';
import { findShopItem } from '@/lib/shop';

/** POST /api/shop/buy { itemId } - spends Shards on a cosmetic. */
export async function POST(req: Request) {
  const auth = await getAuthenticatedUser(req);
  if (!auth) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const body = await req.json().catch(() => ({}));
  const item = findShopItem(body?.itemId);
  if (!item) return NextResponse.json({ error: 'That item is not in the shop' }, { status: 404 });
  if (item.premium || !item.price) return NextResponse.json({ error: `${item.name} comes with Ascend` }, { status: 400 });
  const price = item.price;

  try {
    const result = await prisma.$transaction(async tx => {
      // Only takes the Shards if the wallet still has enough at this moment.
      const spent = await tx.user.updateMany({ where: { id: auth.userId, shards: { gte: price } }, data: { shards: { decrement: price } } });
      if (spent.count === 0) throw new Error('NOT_ENOUGH');
      await tx.ownedItem.create({ data: { userId: auth.userId, itemId: item.id, price } });
      return tx.user.findUnique({ where: { id: auth.userId }, select: { shards: true } });
    });
    return NextResponse.json({ ok: true, itemId: item.id, shards: result?.shards ?? 0 });
  } catch (e) {
    if (e instanceof Error && e.message === 'NOT_ENOUGH') {
      return NextResponse.json({ error: `You need ${price - auth.user.shards} more Shards` }, { status: 400 });
    }
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
      return NextResponse.json({ error: 'You already own this' }, { status: 409 });
    }
    console.error('Shop buy failed', e);
    return NextResponse.json({ error: 'Could not buy that right now' }, { status: 500 });
  }
}
