// Is any app's public page or update list behind what was released? Run it before calling a release done.
//   npm run behind
// Reads each app's newest v tag from its own repository (checked out beside this one), and what is live on the site.
// An app with no update list, or not named below, fails: installed copies must be able to find a newer version.
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { localSigns } from './public-only.mjs';

const APPS = {
  haul: { folder: 'idm-personal', feed: 'haul/update/latest.yml' },
  vlx: { folder: 'prj-vlx', feed: 'vlx/update/latest.json' },
  'story-maker': { folder: 'audio-story-maker', feed: 'story-maker/update/latest.yml' },
};

const number = (v) => v.split('.').reduce((n, part) => n * 10_000 + Number(part), 0);

export function newest(tags) {
  const versions = tags.flatMap((t) => /^v(\d+\.\d+\.\d+)$/.exec(t)?.[1] ?? []);
  return versions.sort((a, b) => number(b) - number(a))[0] ?? null;
}

export function problems({ slug, released, page, feed }) {
  const found = [];
  if (!released) return [`${slug}: no released version found`];
  if (number(page) < number(released)) found.push(`${slug}: the page offers ${page}, released ${released}`);
  if (!feed) found.push(`${slug}: no update list on the site, so installed copies never hear of ${released}`);
  else if (number(feed) < number(released)) found.push(`${slug}: the update list names ${feed}, released ${released}`);
  return found;
}

let liveText = '';

/** The version a live update list names: latest.yml, or VLX's signed latest.json. */
async function live(url) {
  const reply = await fetch(url, { cache: 'no-store' });
  if (!reply.ok) return null;
  const text = await reply.text();
  liveText = text;
  if (url.endsWith('.json')) return JSON.parse(JSON.parse(text).index).version;
  return /^version: (\S+)$/m.exec(text)?.[1] ?? null;
}

async function main() {
  const { PRODUCTS, SITE } = await import('../site/products.mjs');
  const beside = path.resolve(import.meta.dirname, '..', '..');
  const [owner, repo] = SITE.repo.split('/');
  const found = [];
  for (const product of PRODUCTS.filter((p) => p.kind === 'app' && p.status !== 'Coming soon')) {
    const app = APPS[product.slug];
    if (!app) { found.push(`${product.slug}: not listed in scripts/behind.mjs`); continue; }
    const tags = execFileSync('git', ['-C', path.join(beside, app.folder), 'ls-remote', '--tags', '--refs', 'origin'], { encoding: 'utf8' })
      .split('\n').map((line) => line.split('refs/tags/')[1]?.trim()).filter(Boolean);
    const entry = { slug: product.slug, released: newest(tags), page: product.version, feed: await live(`https://${owner}.github.io/${repo}/${app.feed}`) };
    console.log(`${entry.slug}: released ${entry.released}, page ${entry.page}, update list ${entry.feed ?? 'none'}`);
    found.push(...problems(entry));
    // And nothing of the owner's own -local copies may be on the public side.
    const assets = execFileSync('gh', ['release', 'view', `${product.slug}-v${product.version}`, '-R', SITE.repo, '--json', 'assets,body', '--jq', '[.body, .assets[].name] | join("\\n")'], { encoding: 'utf8' });
    found.push(...localSigns({ [`the ${product.slug} update list`]: liveText, [`the ${product.slug} release`]: assets }));
    liveText = '';
  }
  if (found.length) {
    console.error(`\nBEHIND:\n${found.map((f) => `  ${f}`).join('\n')}`);
    process.exitCode = 1;
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
