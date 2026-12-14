import { test } from 'node:test';
import assert from 'node:assert/strict';
import { beginSend, cleanNonce } from '../src/lib/sendOnce.ts';

test('a repeated nonce returns the first result', async () => {
  const first = beginSend('u1:abcdef1');
  assert.ok('finish' in first);
  const second = beginSend('u1:abcdef1');
  assert.ok('prior' in second);
  first.finish({ id: 'm1' });
  assert.deepEqual(await second.prior, { id: 'm1' });
  const third = beginSend('u1:abcdef1');
  assert.ok('prior' in third);
  assert.deepEqual(await third.prior, { id: 'm1' });
});

test('a failed send can be tried again', async () => {
  const first = beginSend('u1:failed01');
  assert.ok('finish' in first);
  first.finish(null);
  assert.ok('finish' in beginSend('u1:failed01'));
});

test('nonces are checked', () => {
  assert.equal(cleanNonce('tmp-abc-1'), 'tmp-abc-1');
  assert.equal(cleanNonce('x'), null);
  assert.equal(cleanNonce('bad nonce!'), null);
  assert.equal(cleanNonce(42), null);
});
