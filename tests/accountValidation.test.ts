import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cleanUsername, passwordProblem, normalizeEmail } from '../src/lib/accountValidation.ts';

test('usernames: trimmed, optional @, letters numbers _ . only, 2-32', () => {
  assert.equal(cleanUsername('  @Aeris_01 '), 'Aeris_01');
  assert.equal(cleanUsername('a'), null);
  assert.equal(cleanUsername('has space'), null);
  assert.equal(cleanUsername('x'.repeat(33)), null);
  assert.equal(cleanUsername(42), null);
});

test('passwords need 8+ chars with a letter and a number', () => {
  assert.equal(passwordProblem('Secret123'), null);
  assert.match(passwordProblem('short1') || '', /8 characters/);
  assert.match(passwordProblem('onlyletters') || '', /letter and one number/);
  assert.match(passwordProblem('12345678') || '', /letter and one number/);
});

test('emails are lowercased and checked', () => {
  assert.equal(normalizeEmail(' Ansh@Gmail.COM '), 'ansh@gmail.com');
  assert.equal(normalizeEmail('nope'), null);
  assert.equal(normalizeEmail('a@b'), null);
});
