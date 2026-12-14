import { test } from 'node:test';
import assert from 'node:assert/strict';
import { inviteCodeFrom, inviteCodesIn } from '../src/lib/invite.ts';

test('codes come out of links and bare codes', () => {
  assert.equal(inviteCodeFrom('https://bimzi.live/invite/abc12345'), 'abc12345');
  assert.equal(inviteCodeFrom('  abc12345 '), 'abc12345');
  assert.equal(inviteCodeFrom('http://103.129.96.48:3100/invite/Zx9-_q?x=1'), 'Zx9-_q');
  assert.equal(inviteCodeFrom('not a code!'), null);
  assert.equal(inviteCodeFrom(''), null);
});

test('invite links in a message are found once each', () => {
  assert.deepEqual(inviteCodesIn('join https://bimzi.live/invite/abc12345 and https://bimzi.live/invite/abc12345 now'), ['abc12345']);
  assert.deepEqual(inviteCodesIn('no links here'), []);
  assert.deepEqual(inviteCodesIn('(https://bimzi.live/invite/qq11ww22)'), ['qq11ww22']);
});
