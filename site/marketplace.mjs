// Story Maker's Marketplace: the sound packs, from the catalogue that the app itself reads. `pnpm pack:build` in the
// app's repository writes catalogue.json, covers/, banners/ and previews/; they are copied here and go on the site as
// they are. The licence belongs to a pack, so it is shown once for each pack and never on a sound.
import { cpSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { card, esc, heading, page } from './build.mjs';

export const DATA = 'site/story-maker/marketplace';
export const hasMarketplace = () => existsSync(`${DATA}/catalogue.json`);

const size = (bytes) => `${(bytes / 1e6).toFixed(1)} MB`;
const KINDS = { music: 'Music', ambience: 'Ambience', sfx: 'Effect' };

export function marketplace(catalogue) {
  const sounds = new Map(catalogue.sounds.map((s) => [s.id, s]));
  const styles = new Map(catalogue.transitions.map((t) => [t.id, t.title]));

  const index = catalogue.packs.map((p) => card(
    `<img src="${esc(p.art)}" alt="" width="600" height="300"><h3 class="ds-h2-card">${esc(p.title)}</h3><p>${p.sounds.length} sounds · ${size(p.zip.bytes)}</p>`, `#${esc(p.id)}`)).join('');

  // A catalogue this page does not understand stops the build.
  const known = (value, what) => {
    if (value === undefined) throw new Error(`The catalogue has an unknown ${what}.`);
    return value;
  };

  const sound = (id) => {
    const s = sounds.get(id);
    return `<li><span class="name">${esc(s.title)}</span><small>${known(KINDS[s.type], `sound type "${s.type}"`)} · ${Math.round(s.seconds)} s</small><audio controls preload="none" src="${esc(s.preview)}" aria-label="Preview of ${esc(s.title)}"></audio></li>`;
  };

  const packs = catalogue.packs.map((p) => `<section class="pack" id="${esc(p.id)}">
<img class="banner" src="${esc(p.banner)}" alt="" width="1600" height="900" loading="lazy">
${heading(p.title)}
<p class="why">${esc(p.blurb)}</p>
<p class="facts">${p.sounds.length} sounds · ${size(p.zip.bytes)} · Licence: ${esc(p.licence)}</p>
<div class="row"><a class="btn primary" href="${esc(p.zip.url)}" aria-label="Download .zip of ${esc(p.title)}">Download .zip</a></div>
${p.transitions.length ? `<p class="styles">Transition styles: ${p.transitions.map((t) => esc(known(styles.get(t), `transition "${t}"`))).join(', ')}</p>` : ''}
<ul class="sounds">${p.sounds.map(sound).join('')}</ul>
</section>`).join('\n');

  return page('Story Maker Marketplace: sound packs', 'Themed sound packs for Story Maker, with a preview of every sound.', '../../', `<section class="hero center">
<h1 class="ds-display-hero split">Marketplace</h1>
<p class="line">Themed sound packs for Story Maker.</p>
<p>Listen here, download a pack, then add the zip in Story Maker 0.14 or later with “Add a pack from a file”.</p>
<p class="fine">Each player gives the first 8 seconds of a sound.</p>
</section>
<section><ul class="cards packs">${index}</ul></section>
${packs}`);
}

/** Writes the page and copies the data beside it. Without a catalogue there is no page. */
export function writeMarketplace(out) {
  if (!hasMarketplace()) return;
  const dir = `${out}/story-maker/marketplace`;
  mkdirSync(dir, { recursive: true });
  cpSync(DATA, dir, { recursive: true });
  writeFileSync(`${dir}/index.html`, marketplace(JSON.parse(readFileSync(`${DATA}/catalogue.json`, 'utf8'))));
}
