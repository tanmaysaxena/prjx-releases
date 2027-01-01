// What changed in each product, from its GitHub releases, for the Changelog window. GitHub renders the notes itself and
// cleans them (`body_html`). Read while the site is built; a product whose releases cannot be read has no link.
import { SITE } from './products.mjs';

/** How many versions a window holds, the newest ones. */
export const KEPT = 40;
const PAGES = 5;

/** Where a product's versions are released: an app here, as `<slug>-v1.2.3`; a tool in its own repo, as `v1.2.3`. */
export const sourceOf = (p) => (p.kind === 'app'
  ? { repo: SITE.repo, tag: new RegExp(`^${p.slug}-v(\\d.*)$`) }
  : { repo: new URL(p.link.url).pathname.slice(1), tag: /^v(\d.*)$/ });

/** A link that leads anywhere but to another site would lead nowhere from here: its words are kept, not the address. */
const safe = (html) => html.replace(/\shref="(?!https:|#)[^"]*"/g, '');

/** The versions of one product among its repo's releases, newest first. */
export function versionsOf(p, releases) {
  const { tag } = sourceOf(p);
  return releases
    .filter((r) => !r.draft && !r.prerelease && tag.test(r.tag_name) && r.body_html?.trim())
    .sort((a, b) => b.published_at.localeCompare(a.published_at))
    .slice(0, KEPT)
    .map((r) => ({ version: tag.exec(r.tag_name)[1], date: r.published_at.slice(0, 10), html: safe(r.body_html) }));
}

/** All releases of a repo. One try more for each page, then none at all: half a list would lose versions unnoticed. */
async function releasesOf(repo, { get, token, warn }) {
  const headers = { accept: 'application/vnd.github.full+json', ...(token && { authorization: `Bearer ${token}` }) };
  const all = [];
  for (let page = 1; page <= PAGES; page++) {
    let list, why;
    for (let tries = 0; tries < 2 && !list; tries++) {
      try {
        const answer = await get(`https://api.github.com/repos/${repo}/releases?per_page=100&page=${page}`, { headers, signal: AbortSignal.timeout(15_000) });
        if (answer.ok) list = await answer.json();
        else why = `HTTP ${answer.status}`;
      } catch (error) {
        why = error.message;
      }
    }
    if (!list) {
      warn(`No changelog from ${repo}: ${why}`);
      return [];
    }
    all.push(...list);
    if (list.length < 100) break;
  }
  return all;
}

/** The versions of every product, by slug. Never throws for want of the API. */
export async function fetchChangelogs(products, { get = fetch, token = process.env.GITHUB_TOKEN, warn = console.warn } = {}) {
  const asked = new Map();
  const releases = (repo) => asked.get(repo) ?? asked.set(repo, releasesOf(repo, { get, token, warn })).get(repo);
  return Object.fromEntries(await Promise.all(products.map(async (p) => [p.slug, p.version ? versionsOf(p, await releases(sourceOf(p).repo)) : []])));
}
