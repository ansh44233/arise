/**
 * Shop rules: the Shards wallet, the daily reward, level-up rewards and the Ascend plan.
 * Pure functions so the API and the tests agree. Prices of cosmetics live in profileStyle.ts.
 */
import { EFFECTS, FRAMES, TITLES, isShopItem, type Unlockable } from './profileStyle.ts';

export type ShopKind = 'frame' | 'effect' | 'title';

export interface ShopItem extends Unlockable {
  kind: ShopKind;
}

export const SHOP_ITEMS: readonly ShopItem[] = [
  ...FRAMES.filter(isShopItem).map(i => ({ ...i, kind: 'frame' as const })),
  ...EFFECTS.filter(isShopItem).map(i => ({ ...i, kind: 'effect' as const })),
  ...TITLES.filter(isShopItem).map(i => ({ ...i, kind: 'title' as const })),
];

export function findShopItem(id: unknown): ShopItem | undefined {
  return typeof id === 'string' ? SHOP_ITEMS.find(i => i.id === id) : undefined;
}

/** Daily reward: 40 Shards, +10 for each day in a row up to +60. Ascend doubles it. */
export const DAILY_BASE = 40;
export const DAILY_STREAK_STEP = 10;
export const DAILY_STREAK_MAX_BONUS = 60;

function previousDay(day: string): string {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
}

export interface DailyResult {
  amount: number;
  streak: number;
  day: string;
}

/**
 * The reward for claiming on `today` (a UTC day, YYYY-MM-DD), or null if it was already claimed today.
 * The streak continues when the last claim was yesterday, otherwise it starts again at 1.
 */
export function dailyReward(lastDay: string | null, streak: number, today: string, premium: boolean): DailyResult | null {
  if (lastDay === today) return null;
  const nextStreak = lastDay && lastDay === previousDay(today) ? Math.max(0, streak) + 1 : 1;
  const bonus = Math.min(DAILY_STREAK_MAX_BONUS, (nextStreak - 1) * DAILY_STREAK_STEP);
  const amount = (DAILY_BASE + bonus) * (premium ? 2 : 1);
  return { amount, streak: nextStreak, day: today };
}

/** Shards for reaching `level` (each new level pays a little more). */
export function levelUpShards(level: number): number {
  return 50 + Math.max(0, Math.floor(level)) * 10;
}

/** Shards for every level gained between two levels, for example after one message crosses a level. */
export function shardsForLevels(fromLevel: number, toLevel: number): number {
  let total = 0;
  for (let l = Math.floor(fromLevel) + 1; l <= Math.floor(toLevel); l++) total += levelUpShards(l);
  return total;
}

/** Ascend plans. Amounts are in paise (₹1 = 100 paise). */
export const PLANS = {
  MONTH: { id: 'MONTH', name: 'Ascend monthly', amount: 9900, days: 30, label: '₹99 / month' },
  YEAR: { id: 'YEAR', name: 'Ascend yearly', amount: 99900, days: 365, label: '₹999 / year' },
} as const;
export type PlanId = keyof typeof PLANS;

export function isPlanId(v: unknown): v is PlanId {
  return v === 'MONTH' || v === 'YEAR';
}

export function isPremium(premiumUntil: Date | string | null | undefined, now: Date): boolean {
  if (!premiumUntil) return false;
  const t = new Date(premiumUntil).getTime();
  return Number.isFinite(t) && t > now.getTime();
}

/** New end date when a plan is bought: time left on the current plan is kept. */
export function extendPremium(premiumUntil: Date | null | undefined, days: number, now: Date): Date {
  const start = premiumUntil && premiumUntil.getTime() > now.getTime() ? premiumUntil.getTime() : now.getTime();
  return new Date(start + days * 86_400_000);
}

export const ASCEND_PERKS: readonly string[] = [
  'Double Shards from the daily reward',
  'The Eclipse frame, the Galaxy effect and the Ascended title',
  'An Ascended badge on your profile',
  'Supports the people building Arise',
];
