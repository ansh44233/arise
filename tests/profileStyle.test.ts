import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateProfileUpdate, PROFILE_LIMITS, FRAMES, EFFECTS, TITLES } from '../src/lib/profileStyle.ts';

test('only fields present are returned, trimmed, empty becomes null', () => {
  assert.deepEqual(validateProfileUpdate({ displayName: '  Ansh  ', about: '' }, 1), { displayName: 'Ansh', about: null });
  assert.deepEqual(validateProfileUpdate({}, 1), {});
});

test('length limits are enforced', () => {
  assert.throws(() => validateProfileUpdate({ displayName: 'x'.repeat(PROFILE_LIMITS.displayName + 1) }, 1), /at most/);
  assert.equal(validateProfileUpdate({ about: 'y'.repeat(PROFILE_LIMITS.about) }, 1).about?.length, PROFILE_LIMITS.about);
});

test('colours must be hex and are lower-cased', () => {
  assert.equal(validateProfileUpdate({ accentColor: '#AABBCC' }, 1).accentColor, '#aabbcc');
  assert.throws(() => validateProfileUpdate({ accentColor2: 'red' }, 1), /Colours/);
});

test('locked cosmetics are refused until the level is reached', () => {
  const gilt = FRAMES.find(f => f.id === 'gilt')!;
  assert.throws(() => validateProfileUpdate({ profileFrame: 'gilt' }, gilt.minLevel - 1), /unlocks at level/);
  assert.equal(validateProfileUpdate({ profileFrame: 'gilt' }, gilt.minLevel).profileFrame, 'gilt');
  assert.throws(() => validateProfileUpdate({ profileEffect: 'nope' }, 99), /Unknown effect/);
  for (const list of [FRAMES, EFFECTS, TITLES]) assert.ok(list.some(i => i.minLevel === 1), 'something is free at level 1');
});

test('images: https urls and small data urls only', () => {
  assert.equal(validateProfileUpdate({ avatarUrl: 'https://x.test/a.png' }, 1).avatarUrl, 'https://x.test/a.png');
  assert.throws(() => validateProfileUpdate({ avatarUrl: 'http://x.test/a.png' }, 1), /must be/);
  assert.throws(() => validateProfileUpdate({ avatarUrl: 'data:text/html;base64,AAAA' }, 1), /must be/);
  const big = 'data:image/png;base64,' + 'A'.repeat(PROFILE_LIMITS.avatarDataUrl);
  assert.throws(() => validateProfileUpdate({ avatarUrl: big }, 1), /too large/);
  assert.ok(validateProfileUpdate({ avatarUrl: 'data:image/webp;base64,AAAA' }, 1).avatarUrl);
});

test('banner preset must be known', () => {
  assert.equal(validateProfileUpdate({ bannerPreset: 'scene-3' }, 1).bannerPreset, 'scene-3');
  assert.throws(() => validateProfileUpdate({ bannerPreset: 'scene-99' }, 1), /Unknown banner/);
});
