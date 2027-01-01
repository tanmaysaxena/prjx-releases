// The quiet line of facts about each product: when its version came out, how often it was downloaded, how many commits made it.
// Dates and downloads come from GitHub while the site is built. What is not known is left out: never a zero, never a guess.
import { SITE } from './products.mjs';

const INSTALLER = /\.(exe|msi|dmg|pkg|deb|rpm|appimage)$/i;

/** Where the version on the page was released. */
export const releaseOf = (p) => (p.kind === 'app'
  ? { repo: SITE.repo, tag: `${p.slug}-v${p.version}` }
  : { repo: new URL(p.link.url).pathname.slice(1), tag: `v${p.version}` });

/**
 * `releases`: what GitHub lists for the product's repository, or null. The date is of the version on the page; the
 * downloads are the installers of every version of an app.
 */
export function statsOf(p, releases) {
  const stats = {};
  const release = releases?.find((r) => r.tag_name === releaseOf(p).tag);
  if (release && !Number.isNaN(Date.parse(release.published_at ?? ''))) stats.updated = new Date(release.published_at).toISOString().slice(0, 10);
  if (release && p.kind === 'app') {
    stats.downloads = releases.filter((r) => r.tag_name.startsWith(`${p.slug}-v`))
      .flatMap((r) => r.assets ?? []).filter((a) => INSTALLER.test(a.name)).reduce((sum, a) => sum + a.download_count, 0);
  }
  // A count that was left behind by a new version is not shown.
  if (p.commits?.at === p.version) stats.commits = p.commits.count;
  return stats;
}

/** One try more, then without. `get` and `warn` are for the tests. */
async function ask(repo, { get, token, warn }) {
  const headers = { accept: 'application/vnd.github+json', ...(token && { authorization: `Bearer ${token}` }) };
  let why;
  for (let tries = 0; tries < 2; tries++) {
    try {
      const answer = await get(`https://api.github.com/repos/${repo}/releases?per_page=100`, { headers, signal: AbortSignal.timeout(15_000) });
      if (answer.ok) return await answer.json();
      why = `HTTP ${answer.status}`;
    } catch (error) {
      why = error.message;
    }
  }
  warn(`No date and downloads from ${repo}: ${why}`);
  return null;
}

/** The stats of every product, by slug. Never throws for want of the API. */
export async function fetchStats(products, { get = fetch, token = process.env.GITHUB_TOKEN, warn = console.warn } = {}) {
  const lists = new Map();
  const list = (repo) => lists.get(repo) ?? lists.set(repo, ask(repo, { get, token, warn })).get(repo);
  return Object.fromEntries(await Promise.all(products.map(async (p) => [p.slug, p.version ? statsOf(p, await list(releaseOf(p).repo)) : {}])));
}

const count = (n, word) => `${n.toLocaleString('en-US')} ${word}${n === 1 ? '' : 's'}`;
export const day = (iso) => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });

export function statsLine({ updated, downloads, commits } = {}) {
  const facts = [
    updated && `Updated <time datetime="${updated}">${day(updated)}</time>`,
    downloads !== undefined && count(downloads, 'download'),
    commits && count(commits, 'iteration'),
  ].filter(Boolean);
  return facts.length ? `<p class="stats">${facts.map((fact) => `<span>${fact}</span>`).join(' ')}</p>` : '';
}
