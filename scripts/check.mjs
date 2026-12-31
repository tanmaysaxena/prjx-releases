// Builds the site and checks it: pages exist, local links resolve, platforms without a build are off, and (with
// --online) every download link answers.
import { existsSync, readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { build } from '../site/build.mjs';
import { DATA, hasMarketplace } from '../site/marketplace.mjs';
import { PRODUCTS } from '../site/products.mjs';
import { FEED } from './vlx-feed.mjs';

await build();
const pages = ['', 'licence/', 'privacy/feedback/', ...PRODUCTS.map((p) => `${p.slug}/`), ...(hasMarketplace() ? ['story-maker/marketplace/'] : [])];
const packs = hasMarketplace() ? JSON.parse(readFileSync(`${DATA}/catalogue.json`, 'utf8')).packs : [];
for (const { id, zip } of packs) assert.match(zip.url, /^(https:\/\/|zips\/[\w.-]+\.zip$)/, `${id}: bad zip address`);
// A catalogue built with --local points at zips that are not on the site. That may be tried here, never published.
const local = packs.filter((p) => !p.zip.url.startsWith('https://'));
for (const dir of pages) {
  const html = readFileSync(`dist/${dir}index.html`, 'utf8');
  for (const [, link] of html.matchAll(/(?:href|src)="([^"]+)"/g)) {
    if (/^(https:|#)/.test(link) || local.some((p) => p.zip.url === link)) continue;
    const target = new URL(link.split('#')[0], `file:///dist/${dir}`).pathname.slice(1);
    assert.ok(existsSync(target.endsWith('/') ? `${target}index.html` : target), `${dir || 'home'}: broken link ${link}`);
  }
}
for (const p of PRODUCTS.filter((x) => x.kind === 'app')) {
  const html = readFileSync(`dist/${p.slug}/index.html`, 'utf8');
  const off = 3 - Object.keys(p.downloads).length;
  // Each page shows the buttons at the top, and again at the foot unless the product is not out yet.
  const times = p.status === 'Coming soon' ? 1 : 2;
  assert.equal(html.split('aria-disabled="true"').length - 1, off * times, `${p.slug}: wrong number of switched-off buttons`);
}
// Every platform with a download says how to get past its system's warning.
for (const p of PRODUCTS.filter((x) => x.kind === 'app' && x.status !== 'Coming soon')) {
  const html = readFileSync(`dist/${p.slug}/index.html`, 'utf8');
  for (const key of Object.keys(p.downloads)) assert.ok(html.includes(`id="guide-${key}"`), `${p.slug}: no install steps for ${key}`);
}
// Every Changelog button has its window on the same page.
for (const dir of pages) {
  const html = readFileSync(`dist/${dir}index.html`, 'utf8');
  for (const [, slug] of html.matchAll(/data-log="([^"]+)"/g)) assert.ok(html.includes(`id="log-${slug}"`), `${dir || 'home'}: no changelog window for ${slug}`);
}
// Whoever downloads VLX and whoever is updated get the same file.
if (existsSync(FEED)) {
  const index = JSON.parse(JSON.parse(readFileSync(FEED, 'utf8')).index);
  const vlx = PRODUCTS.find((p) => p.slug === 'vlx');
  assert.equal(index.version, vlx.version, 'the update feed of VLX and its page name different versions');
  assert.equal(index.url, vlx.downloads.windows.url, 'the update feed of VLX and its page name different installers');
  assert.deepEqual(readFileSync(FEED.replace('site/', 'dist/')), readFileSync(FEED), 'the update feed of VLX is not on the site as it was signed');
}
if (process.env.CI) assert.equal(local.length, 0, 'the marketplace links to local zips: build the catalogue without --local');
if (local.length) console.warn(`NOT READY TO PUBLISH: ${local.length} packs point at local zips. Build the catalogue without --local.`);
// Whoever downloads Story Maker and whoever is updated get the same file.
const STORY_LIST = 'site/story-maker/update/latest.yml';
if (existsSync(STORY_LIST)) {
  const list = readFileSync(STORY_LIST, 'utf8');
  const story = PRODUCTS.find((p) => p.slug === 'story-maker');
  assert.match(list, new RegExp(`^version: ${story.version.replaceAll('.', '\\.')}$`, 'm'), 'the update list of Story Maker and its page name different versions');
  assert.ok(list.includes(story.downloads.windows.url), 'the update list of Story Maker and its page name different installers');
  assert.equal(readFileSync(STORY_LIST.replace('site/', 'dist/'), 'utf8'), list, 'the update list of Story Maker is not on the site');
}
if (process.argv.includes('--online')) {
  assert.equal(local.length, 0, 'the marketplace links to zips that are not published');
  for (const { zip } of packs) {
    const res = await fetch(zip.url, { method: 'HEAD' });
    assert.ok(res.ok, `${res.status} ${zip.url}`);
    console.log('ok', Math.round(zip.bytes / 1e6), 'MB', zip.url.split('/').pop());
  }
  for (const p of PRODUCTS) {
    for (const d of [...Object.values(p.downloads ?? {}), ...(p.more ?? [])]) {
      const res = await fetch(d.url, { method: 'HEAD' });
      assert.ok(res.ok, `${res.status} ${d.url}`);
      console.log('ok', Math.round(Number(res.headers.get('content-length')) / 1e6), 'MB', d.url.split('/').pop());
    }
  }
}
console.log(`checked ${pages.length} pages`);
