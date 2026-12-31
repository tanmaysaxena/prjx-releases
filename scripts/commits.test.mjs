import assert from 'node:assert/strict';
import test from 'node:test';
import { moveCommits } from './commits.mjs';

const page = "{ slug: 'a', commits: { at: '1.0.0', count: 2 } },\n{ slug: 'b', commits: { at: '1.0.0', count: 3 } },\n{ slug: 'c' },";

test('moves the count of one product only', () => {
  assert.equal(moveCommits(page, 'a', '1.1.0', 9), page.replace("at: '1.0.0', count: 2", "at: '1.1.0', count: 9"));
});

test('refuses what it cannot move', () => {
  assert.throws(() => moveCommits(page, 'c', '1.1.0', 9), /no commits of c/);
  assert.throws(() => moveCommits(page, 'd', '1.1.0', 9), /no d/);
  assert.throws(() => moveCommits(page, 'a', '1.1.0', 0), /no number/);
});
