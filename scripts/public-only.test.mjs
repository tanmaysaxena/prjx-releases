import assert from 'node:assert/strict';
import { test } from 'node:test';
import { localSigns, publicNotes } from './public-only.mjs';

test('a public release passes', () => {
  assert.deepEqual(localSigns({ 'Story-Maker-0.15.1-win.exe': '', 'update list': 'url: https://x/Story-Maker-0.15.1-win.exe' }), []);
});

test('a -local file, or a list, address or note that names the local copy, is caught', () => {
  assert.equal(localSigns({ 'Story-Maker-local-0.15.1-win.exe': '' }).length, 1);
  assert.equal(localSigns({ 'update list': 'path: Story-Maker-local-0.15.1-win.exe' }).length, 1);
  assert.equal(localSigns({ 'app-update.yml': "url: 'D:/Apps/Story Maker-local Updates'" }).length, 1);
  assert.equal(localSigns({ 'Story Maker-local.exe': '' }).length, 1);
});

test('lines about your own copy are left out of public notes', () => {
  const section = '0.15.1 - 2026-12-29\n\n- Your own copy: it is Story Maker-local now.\n- A new pack.\n';
  assert.equal(publicNotes(section), '0.15.1 - 2026-12-29\n\n- A new pack.\n');
});
