import { test } from 'node:test';
import assert from 'node:assert/strict';
import { xpForLevel, levelFromXp, levelProgress, messageXp, canChangeClass, DAILY_MESSAGE_XP_CAP } from '../src/lib/progression.ts';

test('level thresholds round-trip', () => {
  assert.equal(levelFromXp(0), 1);
  assert.equal(levelFromXp(-5), 1);
  assert.equal(levelFromXp(Number.NaN), 1);
  for (let l = 1; l <= 100; l++) {
    assert.equal(levelFromXp(xpForLevel(l)), l, `level ${l} start`);
    if (l > 1) assert.equal(levelFromXp(xpForLevel(l) - 1), l - 1, `just below level ${l}`);
  }
  assert.equal(levelFromXp(10_000_000), 100);
  assert.equal(xpForLevel(5), 576);
  assert.equal(xpForLevel(15), 7056);
  assert.equal(xpForLevel(30), 30276);
});

test('level progress stays in 0..1', () => {
  assert.equal(levelProgress(0), 0);
  assert.equal(levelProgress(xpForLevel(5)), 0);
  assert.ok(levelProgress(xpForLevel(5) + 100) > 0 && levelProgress(xpForLevel(5) + 100) < 1);
  assert.equal(levelProgress(10_000_000), 1);
});

const now = new Date('2026-12-13T12:00:00Z');

test('message XP needs 3 words', () => {
  assert.equal(messageXp('hi there', { xpToday: 0, xpDay: null, lastXpAt: null }, now).gain, 0);
  assert.equal(messageXp('hello there friend', { xpToday: 0, xpDay: null, lastXpAt: null }, now).gain, 2);
});

test('message XP respects 30s cooldown', () => {
  const recent = new Date(now.getTime() - 10_000);
  const old = new Date(now.getTime() - 31_000);
  assert.equal(messageXp('one two three', { xpToday: 0, xpDay: '2026-12-13', lastXpAt: recent }, now).gain, 0);
  assert.equal(messageXp('one two three', { xpToday: 0, xpDay: '2026-12-13', lastXpAt: old }, now).gain, 2);
});

test('message XP respects the daily cap and resets next day', () => {
  const capped = messageXp('one two three', { xpToday: DAILY_MESSAGE_XP_CAP, xpDay: '2026-12-13', lastXpAt: null }, now);
  assert.equal(capped.gain, 0);
  const almost = messageXp('one two three', { xpToday: DAILY_MESSAGE_XP_CAP - 1, xpDay: '2026-12-13', lastXpAt: null }, now);
  assert.equal(almost.gain, 1);
  const nextDay = messageXp('one two three', { xpToday: DAILY_MESSAGE_XP_CAP, xpDay: '2026-12-12', lastXpAt: null }, now);
  assert.equal(nextDay.gain, 2);
  assert.equal(nextDay.xpToday, 2);
  assert.equal(nextDay.xpDay, '2026-12-13');
});

test('class lock lasts 30 days', () => {
  assert.equal(canChangeClass(null, now), true);
  assert.equal(canChangeClass(new Date(now.getTime() - 29 * 86400000), now), false);
  assert.equal(canChangeClass(new Date(now.getTime() - 30 * 86400000), now), true);
});
