import prisma from '@/lib/prisma';
import { isPremium } from '@/lib/shop';
import type { Access } from '@/lib/profileStyle';

/** Items the user bought plus whether their Ascend plan is active. */
export async function getAccess(user: { id: string; premiumUntil: Date | null }): Promise<Access & { owned: string[]; premium: boolean }> {
  const rows = await prisma.ownedItem.findMany({ where: { userId: user.id }, select: { itemId: true } });
  return { owned: rows.map(r => r.itemId), premium: isPremium(user.premiumUntil, new Date()) };
}
