import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dailyReward, shardsForLevels, levelUpShards, isPremium, extendPremium, SHOP_ITEMS, findShopItem, DAILY_BASE } from '../src/lib/shop.ts';
import { isUnlocked, validateProfileUpdate, FRAMES } from '../src/lib/profileStyle.ts';

test('daily reward: first claim, same day, streak and reset', () => {
  const first = dailyReward(null, 0, '2026-12-14', false);
  assert.deepEqual(first, { amount: DAILY_BASE, streak: 1, day: '2026-12-14' });
  assert.equal(dailyReward('2026-12-14', 1, '2026-12-14', false), null);
  assert.deepEqual(dailyReward('2026-12-14', 1, '2026-12-15', false), { amount: 50, streak: 2, day: '2026-12-15' });
  assert.equal(dailyReward('2026-12-12', 5, '2026-12-15', false)?.streak, 1);
  assert.equal(dailyReward('2026-12-31', 30, '2027-01-01', false)?.amount, 100); // bonus capped at +60
  assert.equal(dailyReward(null, 0, '2026-03-01', true)?.amount, 80); // Ascend doubles
});

test('level-up shards add up across levels', () => {
  assert.equal(shardsForLevels(3, 3), 0);
  assert.equal(shardsForLevels(3, 4), levelUpShards(4));
  assert.equal(shardsForLevels(1, 3), levelUpShards(2) + levelUpShards(3));
});

test('premium dates', () => {
  const now = new Date('2026-12-14T00:00:00Z');
  assert.equal(isPremium(null, now), false);
  assert.equal(isPremium('2026-12-15T00:00:00Z', now), true);
  assert.equal(isPremium(new Date('2026-12-13T00:00:00Z'), now), false);
  assert.equal(extendPremium(null, 30, now).toISOString(), '2027-01-13T00:00:00.000Z');
  const later = new Date('2026-12-20T00:00:00Z');
  assert.equal(extendPremium(later, 30, now).toISOString(), '2027-01-19T00:00:00.000Z'); // keeps time left
});

test('shop items: priced or premium, unique ids, owned or premium unlocks them', () => {
  assert.ok(SHOP_ITEMS.length >= 10);
  assert.equal(new Set(SHOP_ITEMS.map(i => i.id)).size, SHOP_ITEMS.length);
  for (const i of SHOP_ITEMS) assert.ok(i.premium || (i.price && i.price > 0));
  const moon = FRAMES.find(f => f.id === 'moon')!;
  const eclipse = FRAMES.find(f => f.id === 'eclipse')!;
  assert.equal(isUnlocked(moon, 99), false);
  assert.equal(isUnlocked(moon, 1, { owned: ['moon'] }), true);
  assert.equal(isUnlocked(eclipse, 99, { owned: ['moon'] }), false);
  assert.equal(isUnlocked(eclipse, 1, { premium: true }), true);
  assert.equal(findShopItem('gilt'), undefined); // level rewards are not sold
  assert.throws(() => validateProfileUpdate({ profileFrame: 'moon' }, 50), /Buy Moonlit halo/);
  assert.throws(() => validateProfileUpdate({ profileEffect: 'galaxy' }, 50), /comes with Ascend/);
  assert.deepEqual(validateProfileUpdate({ profileFrame: 'moon' }, 1, { owned: ['moon'] }), { profileFrame: 'moon' });
});
