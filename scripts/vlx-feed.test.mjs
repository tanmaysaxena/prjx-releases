// npm test
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { installerUrl, isNewer, isSigned, movePage, nextIndex } from './vlx-feed.mjs';

const of = (version, hard = false, more = {}) => ({ version, hard, sha256: 'ab', size: 5, notes: 'Films open faster.', published: '2026-12-27T10:00:00Z', ...more });

test('versions are compared as numbers', () => {
  assert.ok(isNewer('0.10.0', '0.9.9') && isNewer('1.0.0', '0.99.99') && isNewer('0.3.1', '0.3.0'));
  assert.ok(!isNewer('0.3.0', '0.3.0') && !isNewer('0.2.9', '0.3.0'));
  assert.throws(() => isNewer('0.3', '0.2.0'));
});

test('a soft update keeps the last hard one, and a hard one takes its place', () => {
  const first = nextIndex(null, of('0.3.0'));
  assert.deepEqual([first.serial, first.hardBelow, first.url], [1, null, installerUrl('0.3.0')]);
  const hard = nextIndex(first, of('0.3.1', true));
  assert.deepEqual([hard.serial, hard.hardBelow], [2, '0.3.1']);
  const soft = nextIndex(hard, of('0.3.2'));
  assert.deepEqual([soft.serial, soft.hardBelow], [3, '0.3.1']);
  assert.throws(() => nextIndex(soft, of('0.3.2')), /not newer/);
  for (const notes of ['', ' ', undefined, 'a\nb', 'x'.repeat(501)]) assert.throws(() => nextIndex(null, of('0.3.0', false, { notes })), /--notes/);
});

// Made by the Tauri CLI with a key that was deleted; the same files as in VLX's `src-tauri/tests/fixtures/updates`.
const PUB = readFileSync(new URL('fixtures/key.pub', import.meta.url), 'utf8');
const OTHER = readFileSync(new URL('fixtures/other.pub', import.meta.url), 'utf8');
const { index, signature } = JSON.parse(readFileSync(new URL('fixtures/soft.json', import.meta.url), 'utf8'));

test('only an unchanged index with a signature of this key counts', () => {
  assert.ok(isSigned(index, signature, PUB));
  assert.ok(!isSigned(index.replace('0.3.1', '0.3.2'), signature, PUB));
  assert.ok(!isSigned(index, signature, OTHER));
  const comment = Buffer.from(Buffer.from(signature, 'base64').toString().replace('timestamp:1', 'timestamp:2')).toString('base64');
  assert.ok(!isSigned(index, comment, PUB));
  assert.ok(!isSigned(index, '', PUB) && !isSigned(index, signature, ''));
});

test('only VLX moves on the page', () => {
  const page = readFileSync(new URL('../site/products.mjs', import.meta.url), 'utf8');
  const { text, old } = movePage(page, '99.0.1', 4321);
  const changed = text.split('\n').filter((line, i) => line !== page.split('\n')[i]);
  assert.equal(changed.length, 4);
  assert.ok(changed.some((line) => line.includes("commits: { at: '99.0.1', count: 4321 }")));
  assert.throws(() => movePage(page, '99.0.1'), /number of commits/);
  assert.ok(changed.every((line) => line.includes('99.0.1') && !line.includes(old)));
});
