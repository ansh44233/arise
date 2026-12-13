import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseMessage, mentionsUser } from '../src/lib/markdown.ts';

test('plain text stays one node', () => {
  assert.deepEqual(parseMessage('hello world'), [{ t: 'text', v: 'hello world' }]);
});

test('bold, italic, underline, strike, spoiler', () => {
  assert.deepEqual(parseMessage('a **b** c'), [{ t: 'text', v: 'a ' }, { t: 'bold', c: [{ t: 'text', v: 'b' }] }, { t: 'text', v: ' c' }]);
  assert.equal(parseMessage('*x*')[0].t, 'italic');
  assert.equal(parseMessage('_x_')[0].t, 'italic');
  assert.equal(parseMessage('__x__')[0].t, 'underline');
  assert.equal(parseMessage('~~x~~')[0].t, 'strike');
  assert.equal(parseMessage('||x||')[0].t, 'spoiler');
});

test('nested formatting', () => {
  const n = parseMessage('**bold *and italic***');
  assert.equal(n[0].t, 'bold');
});

test('snake_case words are not italic', () => {
  assert.deepEqual(parseMessage('my_var_name'), [{ t: 'text', v: 'my_var_name' }]);
});

test('inline code and code blocks are not formatted inside', () => {
  assert.deepEqual(parseMessage('`**no**`'), [{ t: 'code', v: '**no**' }]);
  const n = parseMessage('```js\nconst a = **1**;\n```');
  assert.deepEqual(n, [{ t: 'codeblock', v: 'const a = **1**;\n', lang: 'js' }]);
});

test('unclosed code fence is text', () => {
  assert.deepEqual(parseMessage('```oops'), [{ t: 'text', v: '```oops' }]);
});

test('links and mentions', () => {
  const n = parseMessage('see https://example.com/a?b=1, @ansh!');
  assert.deepEqual(n, [
    { t: 'text', v: 'see ' },
    { t: 'link', href: 'https://example.com/a?b=1' },
    { t: 'text', v: ', ' },
    { t: 'mention', name: 'ansh' },
    { t: 'text', v: '!' },
  ]);
  assert.equal(parseMessage('mail a@b.com')[0].t, 'text');
  assert.equal(parseMessage('javascript:alert(1)').length, 1);
});

test('mentionsUser', () => {
  assert.equal(mentionsUser('hey @Ansh', 'ansh'), true);
  assert.equal(mentionsUser('hey @ansh2', 'ansh'), false);
  assert.equal(mentionsUser('@everyone hi', 'x'), true);
  assert.equal(mentionsUser('mail ansh@x.com', 'ansh'), false);
});
