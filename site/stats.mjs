// The quiet line of facts about each product: when its version came out, how often it was downloaded, how many commits made it.
// Dates and downloads come from GitHub while the site is built. What is not known is left out: never a zero, never a guess.
import { SITE } from './products.mjs';

const INSTALLER = /\.(exe|msi|dmg|pkg|deb|rpm|appimage)$/i;
const SHOW_ABOVE = 10;

/** Where the version on the page was released. */
export const releaseOf = (p) => (p.kind === 'app'
  ? { repo: SITE.repo, tag: `${p.slug}-v${p.version}` }
  : { repo: new URL(p.link.url).pathname.slice(1), tag: `v${p.version}` });

/** `release`: what GitHub says about it, or null. */
export function statsOf(p, release) {
  const stats = {};
  if (release?.tag_name === releaseOf(p).tag) {
    if (!Number.isNaN(Date.parse(release.published_at ?? ''))) stats.updated = new Date(release.published_at).toISOString().slice(0, 10);
    const downloads = (release.assets ?? []).filter((a) => INSTALLER.test(a.name)).reduce((sum, a) => sum + a.download_count, 0);
    if (downloads > SHOW_ABOVE) stats.downloads = downloads;
  }
  // A count that was left behind by a new version is not shown.
  if (p.commits?.at === p.version) stats.commits = p.commits.count;
  return stats;
}

/** One try more, then without. `get` and `warn` are for the tests. */
async function ask({ repo, tag }, { get, token, warn }) {
  const headers = { accept: 'application/vnd.github+json', ...(token && { authorization: `Bearer ${token}` }) };
  let why;
  for (let tries = 0; tries < 2; tries++) {
    try {
      const answer = await get(`https://api.github.com/repos/${repo}/releases/tags/${tag}`, { headers, signal: AbortSignal.timeout(15_000) });
      if (answer.ok) return await answer.json();
      why = `HTTP ${answer.status}`;
    } catch (error) {
      why = error.message;
    }
  }
  warn(`No date and downloads for ${tag}: ${why}`);
  return null;
}

/** The stats of every product, by slug. Never throws for want of the API. */
export async function fetchStats(products, { get = fetch, token = process.env.GITHUB_TOKEN, warn = console.warn } = {}) {
  return Object.fromEntries(await Promise.all(products.map(async (p) => [p.slug, statsOf(p, await ask(releaseOf(p), { get, token, warn }))])));
}

const count = (n, word) => `${n.toLocaleString('en-US')} ${word}${n === 1 ? '' : 's'}`;
export const day = (iso) => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });

export function statsLine({ updated, downloads, commits } = {}) {
  const facts = [
    updated && `Updated <time datetime="${updated}">${day(updated)}</time>`,
    downloads && count(downloads, 'download'),
    commits && count(commits, 'iteration'),
  ].filter(Boolean);
  return facts.length ? `<p class="stats">${facts.map((fact) => `<span>${fact}</span>`).join(' ')}</p>` : '';
}
