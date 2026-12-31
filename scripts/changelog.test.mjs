// npm test
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import test from 'node:test';
import { home, product } from '../site/build.mjs';
import { fetchChangelogs, sourceOf, versionsOf } from '../site/changelog.mjs';
import { PRODUCTS } from '../site/products.mjs';

const haul = PRODUCTS.find((p) => p.slug === 'haul');
const tool = PRODUCTS.find((p) => p.slug === 'shepherd-x');
const release = (tag_name, day, body_html = '<p>new</p>', more = {}) => ({ tag_name, published_at: `2026-12-${day}T10:00:00Z`, body_html, ...more });
const count = (text, part) => text.split(part).length - 1;

test('an app takes its own tags here, a tool the versions of its own repo', () => {
  const releases = [release('haul-v0.2.0', '02'), release('haul-v0.10.0', '03'), release('vlx-v1.0.0', '04'), release('story-pack-beach-v1', '05'), release('v1.0.0', '06')];
  assert.deepEqual(versionsOf(haul, releases).map((v) => [v.version, v.date]), [['0.10.0', '2026-12-03'], ['0.2.0', '2026-12-02']]);
  assert.equal(sourceOf(tool).repo, 'tanmaysaxena/shepherd-x');
  assert.deepEqual(versionsOf(tool, releases).map((v) => v.version), ['1.0.0']);
});

test('drafts, prereleases and empty notes are left out, and only the newest 40 are kept', () => {
  const skipped = [release('haul-v9', '28', '<p>x</p>', { draft: true }), release('haul-v8', '28', '<p>x</p>', { prerelease: true }), release('haul-v7', '28', '  ')];
  assert.deepEqual(versionsOf(haul, skipped), []);
  const many = Array.from({ length: 45 }, (_, i) => release(`haul-v${i}`, String(1 + Math.floor(i / 2)).padStart(2, '0')));
  assert.equal(versionsOf(haul, many).length, 40);
});

test('a link that would lead nowhere from this site loses its address', () => {
  const [v] = versionsOf(haul, [release('haul-v1', '01', '<a href="docs/a.md">a</a> <a href="http://x.y">b</a> <a href="https://x.y">c</a>')]);
  assert.equal(v.html, '<a>a</a> <a>b</a> <a href="https://x.y">c</a>');
});

test('a repo is read once, and one that cannot be read gives no versions', async () => {
  const asked = [];
  const warned = [];
  const get = async (url) => {
    asked.push(url);
    return url.includes('shepherd-x') ? { ok: false, status: 403 } : { ok: true, json: async () => [release('haul-v1', '01')] };
  };
  const vlx = PRODUCTS.find((p) => p.slug === 'vlx');
  const logs = await fetchChangelogs([haul, vlx, tool], { get, token: '', warn: (line) => warned.push(line) });
  assert.equal(logs.haul.length, 1);
  assert.deepEqual([logs.vlx, logs['shepherd-x']], [[], []]);
  assert.equal(asked.filter((url) => url.includes('prjx-releases')).length, 1);
  assert.match(warned.join(), /shepherd-x: HTTP 403/);
});

const versions = [{ version: '0.2.0', date: '2026-12-02', html: '<p>two</p>' }, { version: '0.1.0', date: '2026-12-01', html: '<p>one</p>' }];

test('a product page has the button beside both sets of downloads, and one window', () => {
  const html = product(haul, {}, versions);
  assert.equal(count(html, 'data-log="haul"'), 2);
  assert.equal(count(html, 'id="log-haul"'), 1);
  assert.match(html, /<details name="log-haul" class="accordion-open-glass" open><summary>0\.2\.0 · <time datetime="2026-12-02">2 Dec 2026<\/time><\/summary>/);
  assert.match(html, /<details name="log-haul"><summary>0\.1\.0/);
  assert.match(html, /class="scrim-modal changes-scrim".*class="control-glass ds-ui-accent-md ds-sheet-close".*class="surface-glass ds-sheet-inset ds-sheet-auto changes-card"/s);
});

test('a home card with versions keeps its link and gets a button outside it', () => {
  const html = home({}, { haul: versions });
  assert.equal(count(html, 'data-log="haul"'), 1);
  assert.equal(count(html, 'id="log-haul"'), 1);
  assert.match(html, /<h3 class="ds-h2-card"><a class="stretch" href="\.\/haul\/">Haul<\/a><\/h3>/);
  assert.doesNotMatch(html, /<a [^>]*href="\.\/haul\/"[^>]*>(?:(?!<\/a>).)*data-log/s);
});

test('with no versions there is no button and the card is one link, as before', () => {
  for (const html of [home(), product(haul)]) assert.doesNotMatch(html, /data-log|<details/);
  assert.match(home(), /<a class="card card-fx light-sweep-host" href="\.\/haul\/">/);
});

test('the sheet rises from the bottom, its title stays put and Close is in Jura', () => {
  const css = readFileSync(new URL('../site/styles.css', import.meta.url), 'utf8');
  // A dialog that can scroll is scrolled to the focused Close button while the card is still below the screen, so the
  // card flashes up high before it rises. `hidden` can be scrolled that way; `clip` cannot.
  assert.match(css, /\.changes \{[^}]*overflow: clip/);
  assert.match(css, /\.changes \.ds-sheet-close \{[^}]*font-family: 'Jura'/);
  assert.match(css, /\.changes h2 \{[^}]*position: sticky; top: 0;[^}]*background:/);
});
