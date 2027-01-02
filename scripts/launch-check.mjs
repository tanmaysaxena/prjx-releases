// Product Hunt's limits for a launch kit (help.producthunt.com, "Build your product page", November 2026), and the
// owner's own: 6 or 7 gallery images.
//   node scripts/launch-check.mjs launch/haul
import { readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const LIMITS = { name: 40, tagline: 60, description: 500, firstComment: 5000 };

const pngSize = (file) => {
  const b = readFileSync(file);
  return b.toString('latin1', 1, 4) === 'PNG' ? `${b.readUInt32BE(16)}x${b.readUInt32BE(20)}` : 'not a PNG';
};

/** What is wrong with the kit in `dir`; empty when it can be submitted. */
export function check(dir, listing = JSON.parse(readFileSync(path.join(dir, 'listing.json'), 'utf8'))) {
  const problems = [];
  for (const [field, most] of Object.entries(LIMITS)) {
    const text = listing[field]?.trim() ?? '';
    if (!text) problems.push(`${field} is missing`);
    else if (text.length > most) problems.push(`${field} is ${text.length} characters, at most ${most}`);
  }
  if (!/^https:\/\//.test(listing.link ?? '')) problems.push('link must be the https address of the product');
  if (!(listing.tags?.length >= 1 && listing.tags.length <= 3)) problems.push('1 to 3 tags are needed');
  if (!['free', 'paid', 'free_options'].includes(listing.pricing)) problems.push('pricing must be free, paid or free_options');

  const { logo, gallery = [] } = listing.images ?? {};
  if (gallery.length < 6 || gallery.length > 7) problems.push(`the gallery has ${gallery.length} images, it should have 6 or 7`);
  for (const [file, want] of [[logo, '240x240'], ...gallery.map((f) => [f, '1270x760'])]) {
    try {
      const full = path.join(dir, file);
      const got = pngSize(full);
      if (got !== want) problems.push(`${file} is ${got}, it should be ${want}`);
      if (statSync(full).size > 2 * 1024 * 1024) problems.push(`${file} is over 2 MB`);
    } catch {
      problems.push(`${file ?? 'logo'} cannot be read`);
    }
  }
  return problems;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const problems = check(process.argv[2]);
  console.log(problems.length ? problems.join('\n') : 'Ready for Product Hunt.');
  process.exitCode = problems.length ? 1 : 0;
}
