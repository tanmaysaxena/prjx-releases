// npm test
import assert from 'node:assert/strict';
import test from 'node:test';
import { home, product } from '../site/build.mjs';
import { PRODUCTS } from '../site/products.mjs';
import { fetchStats, releaseOf, statsLine, statsOf } from '../site/stats.mjs';

const app = { slug: 'haul', kind: 'app', version: '0.29.0', commits: { at: '0.29.0', count: 81 } };
const release = (counts) => ({
  tag_name: 'haul-v0.29.0', published_at: '2026-12-26T16:57:35Z',
  assets: Object.entries(counts).map(([name, download_count]) => ({ name, download_count })),
});

test('an app is released here, a tool in its own public repository', () => {
  assert.deepEqual(releaseOf(app), { repo: 'tanmaysaxena/prjx-releases', tag: 'haul-v0.29.0' });
  assert.deepEqual(releaseOf({ slug: 'x', kind: 'tool', version: '1.0.0', link: { url: 'https://github.com/a/b' } }), { repo: 'a/b', tag: 'v1.0.0' });
});

test('only installers count, over all platforms', () => {
  const files = { 'A.exe': 5, 'A.dmg': 4, 'A.AppImage': 2, 'A.deb': 1, 'A.exe.blockmap': 100, 'SHA256SUMS.txt': 100, 'THIRD_PARTY_NOTICES.txt': 100, 'source.zip': 100 };
  assert.deepEqual(statsOf(app, [release(files)]), { updated: '2026-12-26', downloads: 12, commits: 81 });
});

test('downloads are the real number, over every version of an app', () => {
  const old = { tag_name: 'haul-v0.28.0', assets: [{ name: 'B.exe', download_count: 7 }] };
  const other = { tag_name: 'vlx-v1.0.0', assets: [{ name: 'V.exe', download_count: 100 }] };
  assert.equal(statsOf(app, [release({ 'A.exe': 2 }), old, other]).downloads, 9);
  assert.equal(statsOf(app, [release({})]).downloads, 0);
  assert.match(statsLine({ downloads: 0 }), /0 downloads</);
});

test('what is not known, or belongs to another version, is left out', () => {
  assert.deepEqual(statsOf(app, null), { commits: 81 });
  assert.deepEqual(statsOf({ ...app, version: '0.30.0' }, null), {});
  assert.deepEqual(statsOf({ ...app, version: '0.30.0' }, [release({ 'A.exe': 50 })]), {});
  assert.deepEqual(statsOf({ ...app, commits: undefined }, [{ tag_name: 'haul-v0.29.0', published_at: null }]), { downloads: 0 });
  assert.equal(statsLine({}), '');
});

test('the line reads as words', () => {
  const line = statsLine({ updated: '2026-12-26', downloads: 1234, commits: 1 });
  assert.match(line, /Updated <time datetime="2026-12-26">26 Dec 2026<\/time>/);
  assert.match(line, /1,234 downloads</);
  assert.match(line, /1 iteration</);
});

test('without the API there are no dates and no downloads, and nothing fails', async () => {
  for (const get of [async () => { throw new Error('offline'); }, async () => ({ ok: false, status: 403 }), async () => ({ ok: true, json: async () => { throw new Error('not JSON'); } })]) {
    const stats = await fetchStats([app], { get, warn() {} });
    assert.deepEqual(stats, { haul: { commits: 81 } });
  }
});

test('the token goes to the GitHub API only, and a page is made with what came back', async () => {
  const asked = [];
  const get = async (url, { headers }) => { asked.push([url, headers.authorization]); return { ok: true, json: async () => [release({ 'A.exe': 11 })] }; };
  const stats = await fetchStats([app], { get, token: 'T' });
  assert.deepEqual(asked, [['https://api.github.com/repos/tanmaysaxena/prjx-releases/releases?per_page=100', 'Bearer T']]);
  assert.equal(stats.haul.downloads, 11);
});

test('the cards and the product pages show them', () => {
  const haul = PRODUCTS.find((p) => p.slug === 'haul');
  const stats = { haul: { updated: '2026-12-26', downloads: 11, commits: 81 } };
  for (const html of [home(stats), product(haul, stats.haul)]) assert.equal(html.split('11 downloads').length, 2);
  for (const html of [home(), product(haul)]) assert.ok(!html.includes('class="stats"'));
});

test('every product has a count for the version on its page', () => {
  // Web apps and data collections release no versions.
  for (const p of PRODUCTS.filter((x) => x.version)) assert.ok(p.commits?.at === p.version && Number.isInteger(p.commits.count) && p.commits.count > 0, `${p.slug}: commits`);
});
