import { test } from 'node:test';
import assert from 'node:assert/strict';
import { slowmodeWait, cleanSlowmode, cleanTopic, cleanTimeout, shortWait, uploadExt, isStoredName, fileKind, fileLabel } from '../src/lib/chatRules.ts';

test('slow mode wait counts down and ends at zero', () => {
  const t0 = new Date('2026-12-14T10:00:00Z');
  assert.equal(slowmodeWait(null, 30, t0), 0);
  assert.equal(slowmodeWait(t0, 0, t0), 0);
  assert.equal(slowmodeWait(t0, 30, new Date(t0.getTime() + 1000)), 29);
  assert.equal(slowmodeWait(t0, 30, new Date(t0.getTime() + 29_500)), 1);
  assert.equal(slowmodeWait(t0, 30, new Date(t0.getTime() + 30_000)), 0);
});

test('only offered slow mode and time-out steps are accepted', () => {
  assert.equal(cleanSlowmode(10), 10);
  assert.equal(cleanSlowmode('60'), 60);
  assert.equal(cleanSlowmode(7), null);
  assert.equal(cleanSlowmode(-1), null);
  assert.equal(cleanTimeout(60), 60);
  assert.equal(cleanTimeout(2), null);
});

test('topic is trimmed and length-limited', () => {
  assert.equal(cleanTopic('  raid at 9  '), 'raid at 9');
  assert.equal(cleanTopic(''), '');
  assert.equal(cleanTopic('x'.repeat(1025)), null);
  assert.equal(cleanTopic(5), null);
});

test('short wait text', () => {
  assert.equal(shortWait(45), '45s');
  assert.equal(shortWait(61), '2m');
  assert.equal(shortWait(7200), '2h');
});

test('uploads accept known types and stored names are strict', () => {
  assert.equal(uploadExt('Photo.JPG'), 'jpg');
  assert.equal(uploadExt('clip.webm'), 'webm');
  assert.equal(uploadExt('evil.exe'), null);
  assert.equal(uploadExt('page.html'), null);
  assert.equal(uploadExt('noext'), null);
  assert.ok(isStoredName('0123456789abcdef0123456789abcdef.png'));
  assert.ok(!isStoredName('../etc/passwd'));
  assert.ok(!isStoredName('0123456789abcdef0123456789abcdef.html'));
  assert.ok(!isStoredName('0123456789abcdef0123456789abcdef.png/..'));
});

test('file kind and label from the link', () => {
  assert.equal(fileKind('/api/files/0123456789abcdef0123456789abcdef.png?name=a.png'), 'image');
  assert.equal(fileKind('/api/files/0123456789abcdef0123456789abcdef.mp4'), 'video');
  assert.equal(fileKind('/api/files/0123456789abcdef0123456789abcdef.mp3'), 'audio');
  assert.equal(fileKind('/api/files/0123456789abcdef0123456789abcdef.pdf'), 'file');
  assert.equal(fileKind('data:image/png;base64,AAA'), 'image');
  assert.equal(fileLabel('/api/files/x.pdf?name=Raid%20plan.pdf'), 'Raid plan.pdf');
  assert.equal(fileLabel('data:application/pdf;base64,AA'), 'Download file');
});
