import assert from 'node:assert/strict';
import { test } from 'node:test';
import { newest, problems } from './behind.mjs';

test('the newest version is found by number, not by text', () => {
  assert.equal(newest(['v0.9.0', 'v0.10.0', 'vlx-engine-1', 'v0.2.1']), '0.10.0');
});

test('nothing to say when the page and the update list are on the newest release', () => {
  assert.deepEqual(problems({ slug: 'a', released: '1.2.0', page: '1.2.0', feed: '1.2.0' }), []);
});

test('a page or an update list left behind is named', () => {
  const found = problems({ slug: 'story-maker', released: '0.13.1', page: '0.10.0', feed: null });
  assert.equal(found.length, 2);
  assert.match(found[0], /page offers 0\.10\.0, released 0\.13\.1/);
  assert.match(found[1], /no update list/);
});
