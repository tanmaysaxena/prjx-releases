import assert from 'node:assert/strict';
import test from 'node:test';
import { cleanTaxonomy, isAdult } from '../editions/adult.mjs';

test('adult folders and adult words stay out', () => {
  assert.ok(isAdult('library/sfx/sexy-moans-female/a.mp3'));
  assert.ok(isAdult('library/music/sensual/a.mp3'));
  assert.ok(isAdult('library/sfx/other/a.mp3', { title: 'Soft Moaning 2' }));
  assert.ok(isAdult('library/ambience/indoor/a.mp3', { tags: ['room', 'erotic'] }));
  assert.ok(isAdult('library/sfx/other/sfx_female_moan_01.mp3'));
});

test('ordinary sounds stay, drinks marked "adult" among them', () => {
  assert.ok(!isAdult('library/sfx/household/glass.mp3', { title: 'Glass Clink 01', tags: ['glass', 'adult'] }));
  assert.ok(!isAdult('library/sfx/scifi/thruster.mp3', { title: 'Thruster Fire 000' }));
  assert.ok(!isAdult('library/sfx/voices/kill.mp3', { title: 'Kill Him' }));
});

test('the list of kinds loses the adult ones', () => {
  const got = cleanTaxonomy({ categories: { sfx: ['doors', 'thrusts'], music: ['calm', 'sensual'] }, mood: ['calm', 'sensual'], tags: ['adult', 'door'] });
  assert.deepEqual(got, { categories: { sfx: ['doors'], music: ['calm'] }, mood: ['calm'], tags: ['door'] });
});
