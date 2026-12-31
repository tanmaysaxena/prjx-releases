// The page says how many commits made a version, and shows nothing when the number was counted for another one.
// Every publish script moves it; VLX's does so in vlx-feed.mjs.

/** The products file with `slug`'s count set to the `count` commits that made `version`. Nothing else changes. */
export function moveCommits(text, slug, version, count) {
  if (!Number.isInteger(count) || count < 1) throw new Error(`"${count}" is no number of commits`);
  const start = text.indexOf(`slug: '${slug}'`);
  if (start < 0) throw new Error(`products.mjs has no ${slug}`);
  const next = text.indexOf("slug: '", start + 7);
  const end = next < 0 ? text.length : next;
  const own = text.slice(start, end);
  const line = /commits: \{ at: '[\d.]+', count: \d+ \}/;
  if (!line.test(own)) throw new Error(`products.mjs has no commits of ${slug} to move`);
  return text.slice(0, start) + own.replace(line, `commits: { at: '${version}', count: ${count} }`) + text.slice(end);
}
