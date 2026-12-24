// Makes the whole site into dist/ from products.mjs and one template. No framework.
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { PRODUCTS, SITE } from './products.mjs';

const OUT = 'dist';
const PLATFORMS = [['windows', 'Windows'], ['mac', 'macOS'], ['linux', 'Linux']];

export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const issue = (template, title) => `https://github.com/${SITE.repo}/issues/new?template=${template}.yml&title=${encodeURIComponent(title)}`;

/** A button per platform. One that has no build is there but off, and says so on hover, focus or tap. */
export function downloads(p) {
  return `<div class="row">${PLATFORMS.map(([key, name]) => {
    const d = p.downloads[key];
    return d
      ? `<span class="pick"><a class="btn primary" href="${esc(d.url)}">Download for ${name}</a><small>${esc(d.note)}</small></span>`
      : `<span class="pick soon" data-tip="Coming soon"><button class="btn" type="button" aria-disabled="true" aria-describedby="soon-${p.slug}-${key}">${name}</button><span class="sr" id="soon-${p.slug}-${key}">Coming soon</span></span>`;
  }).join('')}</div>${p.more ? `<p class="more">${p.more.map((m) => `<a href="${esc(m.url)}">${esc(m.label)}</a>`).join(' · ')}</p>` : ''}`;
}

const page = (title, description, root, body) => `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<link rel="stylesheet" href="${root}camo.css">
<link rel="stylesheet" href="${root}styles.css">
</head>
<body>
<header><a class="brand" href="${root}">${esc(SITE.name)}</a><nav><a href="${root}#apps">Apps</a><a href="${root}#tools">Developer tools</a></nav></header>
<main>
${body}
</main>
<footer>
<p>Apps are free for personal use. <a href="${root}licence/">Licence</a> · <a href="${issue('business-licence', 'Business licence: ')}">Ask for a business licence</a> · <a href="${issue('bug', 'Problem: ')}">Report a problem</a></p>
</footer>
</body>
</html>
`;

const cards = (kind, root) => `<ul class="cards">${PRODUCTS.filter((p) => p.kind === kind).map((p) => `
<li><a class="card" href="${root}${p.slug}/">
<span class="tag${p.status === 'Coming soon' ? ' off' : ''}">${esc(p.status)}</span>
<h3>${esc(p.name)}</h3><p>${esc(p.line)}</p>
</a></li>`).join('')}</ul>`;

const pairs = (list) => `<ul class="grid">${list.map(([t, d]) => `<li><h3>${esc(t)}</h3><p>${esc(d)}</p></li>`).join('')}</ul>`;

export function home() {
  return page(`${SITE.name}: ${SITE.tagline}`, SITE.intro, './', `<section class="hero"><h1>${esc(SITE.tagline)}</h1><p>${esc(SITE.intro)}</p></section>
<section id="apps"><h2>Apps</h2>${cards('app', './')}</section>
<section id="tools"><h2>Developer tools</h2>${cards('tool', './')}</section>`);
}

/** A screenshot in a window frame. It opens full size, which helps on a phone. */
const frame = (name, src, alt, [w, h], { phone, eager } = {}) => `<figure class="window${phone ? ' phone' : ''}"><figcaption aria-hidden="true"><i></i><i></i><i></i><span>${esc(name)}</span></figcaption><a href="../assets/${esc(src)}"><img src="../assets/${esc(src)}" alt="${esc(alt)}" width="${w}" height="${h}"${eager ? '' : ' loading="lazy"'}></a></figure>`;

const stage = (p) => (p.hero
  ? `<div class="stage">${frame(p.name, p.hero.src, p.hero.alt, p.hero.size, { eager: true })}<p class="caption">${esc(p.hero.note)}</p></div>`
  : p.flow ? `<ol class="flow">${p.flow.map(([t, d]) => `<li><h3>${esc(t)}</h3><p>${esc(d)}</p></li>`).join('')}</ol>` : '');

/** Picture and benefit, side by side, the sides taking turns. */
const rows = (p) => (p.show ?? []).map((s) => `<section class="feature${s.phone ? ' narrow' : ''}">
<div><span class="eyebrow">${esc(s.eyebrow)}</span><h2>${esc(s.title)}</h2><p>${esc(s.text)}</p><ul>${s.points.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div>
${frame(p.name, s.img, s.alt, s.size, { phone: s.phone })}
</section>`).join('\n');

export function product(p) {
  const soon = p.status === 'Coming soon';
  const get = p.kind === 'app'
    ? downloads(p)
    : `<pre><code>${esc(p.install)}</code></pre><div class="row"><a class="btn primary" href="${esc(p.link.url)}">${esc(p.link.label)}</a></div>`;
  return page(`${p.name}: ${p.line}`, p.pitch, '../', `<section class="hero center">
<span class="tag${soon ? ' off' : ''}">${esc(p.status)}${p.version ? ` · ${esc(p.version)}` : ''}</span>
<h1>${esc(p.name)}</h1><p class="line">${esc(p.line)}</p><p>${esc(p.pitch)}</p>
${get}
${soon ? `<p class="more"><a href="${issue('interest', `Tell me when ${p.name} is ready`)}">Ask to be told when it is ready</a></p>` : ''}
</section>
${stage(p)}
${rows(p)}
<section><h2>What you can do</h2>${pairs(p.features)}</section>
<section><h2>Made for</h2>${pairs(p.uses)}</section>
<section><h2>How it is built</h2><p>${esc(p.story)}</p></section>
<section><h2>Good to know</h2><ul class="notes">${p.goodToKnow.map((n) => `<li>${esc(n)}</li>`).join('')}</ul></section>
<section class="cta"><h2>${soon ? 'Want it when it lands?' : 'Ready to try it?'}</h2>${soon ? `<div class="row"><a class="btn primary" href="${issue('interest', `Tell me when ${p.name} is ready`)}">Register interest</a></div>` : get}</section>`);
}

/** Camo's tokens as plain custom properties: its stylesheet is written for Tailwind, which this site does not use. */
function tokens() {
  const css = readFileSync(createRequire(import.meta.url).resolve('@prjx/camo-tokens/camo-base.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  const blocks = [...css.matchAll(/@theme static \{([^}]*)\}/g)].map((m) => m[1]);
  if (!blocks.length) throw new Error('Camo tokens not found');
  return `:root{${blocks.join('')}}`;
}

export function build() {
  rmSync(OUT, { recursive: true, force: true });
  const write = (dir, html) => { mkdirSync(`${OUT}/${dir}`, { recursive: true }); writeFileSync(`${OUT}/${dir}index.html`, html); };
  write('', home());
  for (const p of PRODUCTS) write(`${p.slug}/`, product(p));
  write('licence/', page(`Licence: ${SITE.name}`, 'The terms for the apps on this site.', '../', `<section><h1>Licence</h1><pre class="wrap">${esc(readFileSync('LICENSE', 'utf8'))}</pre></section>`));
  // Asked for by the Chrome Web Store. The same words as docs/privacy-extension.md in Haul's own repository.
  write('haul/privacy/', page('Privacy: Haul capture', 'What the Haul capture browser extension reads and where it goes.', '../../', `<section><h1>Privacy: Haul capture</h1>
<p>Haul capture hands downloads from your browser to the Haul app on the same computer.</p>
<h2>What it reads</h2><p>Only to do that: the address of a file or video you download, the page it came from, the page’s title and tags, your browser’s user agent, and the cookies for the file’s site so a signed-in download works. It also notices which video files a page loads, to offer them.</p>
<h2>Where it goes</h2><p>Only to the Haul app on your computer. The extension sends nothing to us or to anyone else. Haul then fetches the file from the site it came from.</p>
<h2>What is kept</h2><p>Your settings, in the browser. Haul keeps your list of downloads on your computer.</p>
<p>No selling, advertising, analytics or remote code.</p>
<p>Questions: <a href="https://github.com/${SITE.repo}/issues">open an issue</a>. Last updated 25 December 2026.</p></section>`));
  cpSync('site/styles.css', `${OUT}/styles.css`);
  cpSync('site/assets', `${OUT}/assets`, { recursive: true });
  // The list Haul's marketplace reads. An edit pushed here reaches every copy without a new version.
  cpSync('site/haul', `${OUT}/haul`, { recursive: true });
  writeFileSync(`${OUT}/camo.css`, tokens());
  writeFileSync(`${OUT}/.nojekyll`, '');
}

if (process.argv[1]?.endsWith('build.mjs')) build();
