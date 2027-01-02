import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { check } from './launch-check.mjs';

const kits = path.resolve(import.meta.dirname, '..', 'launch');

test('every launch kit fits Product Hunt’s limits', () => {
  for (const product of readdirSync(kits)) assert.deepEqual(check(path.join(kits, product)), [], product);
});

test('a kit over the limits is reported', () => {
  const dir = path.join(kits, 'haul');
  const listing = JSON.parse(readFileSync(path.join(dir, 'listing.json'), 'utf8'));
  const problems = check(dir, { ...listing, tagline: 'x'.repeat(61), tags: ['a', 'b', 'c', 'd'], images: { logo: listing.images.gallery[0], gallery: [] } });
  assert.deepEqual(problems, ['tagline is 61 characters, at most 60', '1 to 3 tags are needed', 'the gallery has 0 images, it should have 6 or 7', 'images/1-downloads.png is 1270x760, it should be 240x240']);
});
