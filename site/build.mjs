// Makes the whole site into dist/ from products.mjs and one template. No framework.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fetchChangelogs } from './changelog.mjs';
import { hasMarketplace, writeMarketplace } from './marketplace.mjs';
import { PRODUCTS, SITE } from './products.mjs';
import { day, fetchStats, statsLine } from './stats.mjs';

const OUT = 'dist';
const PLATFORMS = [['windows', 'Windows'], ['mac', 'macOS'], ['linux', 'Linux']];

export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const issue = (template, title) => `https://github.com/${SITE.repo}/issues/new?template=${template}.yml&title=${encodeURIComponent(title)}`;

// Platform marks at 20px. The Apple path is from Simple Icons (CC0); the other two are drawn here.
const LOGOS = {
  windows: 'M0 0h11.4v11.4H0zM12.6 0H24v11.4H12.6zM0 12.6h11.4V24H0zM12.6 12.6H24V24H12.6z',
  mac: 'M12.152 6.896c-.948 0-2.415-1.078-3.96-1.04-2.04.027-3.91 1.183-4.961 3.014-2.117 3.675-.546 9.103 1.519 12.09 1.013 1.454 2.208 3.09 3.792 3.039 1.52-.065 2.09-.987 3.935-.987 1.831 0 2.35.987 3.96.948 1.637-.026 2.676-1.48 3.676-2.948 1.156-1.688 1.636-3.325 1.662-3.415-.039-.013-3.182-1.221-3.22-4.857-.026-3.04 2.48-4.494 2.597-4.559-1.429-2.09-3.623-2.324-4.39-2.376-2-.156-3.675 1.09-4.61 1.09zM15.53 3.83c.843-1.012 1.4-2.427 1.245-3.83-1.207.052-2.662.805-3.532 1.818-.78.896-1.454 2.338-1.273 3.714 1.338.104 2.715-.688 3.559-1.701',
  // A penguin: body with the belly and eyes cut out, and two feet.
  linux: 'M12 0c-3 0-4.6 2.2-4.6 5.2 0 2 .1 2.900-1 4.6C4.8 12.3 3.5 14.600 3.5 17c0 1 .2 1.800.6 2.500L7 21.500c1.400.600 3.100.900 5 .9s3.600-.3 5-.9l2.9-2c.4-.7.6-1.500.6-2.500 0-2.400-1.3-4.700-2.9-7.200-1.100-1.700-1-2.600-1-4.600C16.6 2.200 15 0 12 0zM10.2 4a1 1.300 0 1 1 0 2.600 1 1.300 0 0 1 0-2.600zM13.8 4a1 1.300 0 1 1 0 2.600 1 1.300 0 0 1 0-2.600zM12 10c1.9 0 4.500 4.300 4.500 7.300 0 2.300-2 3.200-4.5 3.2s-4.5-.9-4.5-3.200C7.5 14.300 10.1 10 12 10zM4.6 19l4.300 2.700c.9.600.6 2.300-.8 2.300H3c-1.3 0-2-.9-1.5-2zM19.4 19l-4.3 2.700c-.9.600-.6 2.300.8 2.3H21c1.3 0 2-.9 1.5-2z',
};
const logo = (key) => `<svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" fill-rule="evenodd" aria-hidden="true"><path d="${LOGOS[key]}"/></svg>`;

/** The three platforms side by side. One that has no build is there but off, and says so on hover, focus or tap. */
export function downloads(p) {
  return `<p class="get">Download installation package for</p><div class="row platforms">${PLATFORMS.map(([key, name]) => {
    const d = p.downloads[key];
    return d
      ? `<span class="pick"><a class="btn primary" href="${esc(d.url)}" data-install="${key}">${logo(key)}${name}</a><small>${esc(d.note)}</small></span>`
      : `<span class="pick soon" data-tip="Coming soon"><button class="btn" type="button" aria-disabled="true" aria-describedby="soon-${p.slug}-${key}">${logo(key)}${name}</button><span class="sr" id="soon-${p.slug}-${key}">Coming soon</span></span>`;
  }).join('')}</div><p class="allow"><a href="#install">First time? Install in three quick steps.</a></p>${p.more ? `<p class="more">${p.more.map((m) => `<a href="${esc(m.url)}">${esc(m.label)}</a>`).join(' · ')}</p>` : ''}`;
}

// The installers are not signed, so each system asks once. These are the system's own ways to allow one.
const INSTALL = {
  windows: (app) => [
    ['Keep the file', 'If your browser says it is not commonly downloaded, open its menu and choose Keep.'],
    ['Run it', 'Open the installer. On the blue Windows screen, choose <b>More info</b>.'],
    ['Allow it', `Choose <b>Run anyway</b>. ${app} installs, and you can start it from the Start menu.`],
  ],
  mac: (app) => [
    ['Move it in', `Open the .dmg file and drag ${app} to <b>Applications</b>.`],
    ['Try it once', `Open ${app}. When macOS asks, choose <b>Done</b>.`],
    ['Allow it', `In <b>System Settings → Privacy &amp; Security</b>, scroll down and choose <b>Open Anyway</b>. If it says “damaged”, run <code>xattr -dr com.apple.quarantine /Applications/${app}.app</code> in Terminal.`],
  ],
  linux: (app) => [
    ['Allow it to run', 'Right-click the AppImage, open Properties and allow it to run as a program. Or use <code>chmod +x</code>.'],
    ['Add one library', 'Ubuntu 22.04 and later need <code>libfuse2</code> (<code>libfuse2t64</code> on 24.04).'],
    ['Open it', `Double-click to start ${app}. Prefer a package? Take the Debian one.`],
  ],
};
const SMART_APP_CONTROL = 'No “Run anyway” button? Smart App Control on your PC allows signed apps only.';

const steps = (p, key) => `<ol class="steps">${INSTALL[key](esc(p.name)).map(([t, d]) => `<li><strong>${t}</strong><span>${d}</span></li>`).join('')}</ol>${key === 'windows' ? `<p class="fine">${SMART_APP_CONTROL}</p>` : ''}`;
const platforms = (p) => PLATFORMS.filter(([key]) => p.downloads[key]);
const WHY = 'Your computer asks you to confirm a new app once. Three quick steps and you are in.';

/** The steps on the page, and for each platform the same steps in a window that opens with the download. */
const installGuide = (p) => `<section id="install">${heading('Install in three steps')}<p class="why">${WHY}</p><ul class="cards" tabindex="0" aria-label="Install steps for each system">${platforms(p).map(([key, name]) =>
  card(`<span class="icon" aria-hidden="true">${logo(key)}</span><h3 class="ds-h2-card">${name}</h3>${steps(p, key)}`)).join('')}</ul></section>
${platforms(p).map(([key, name]) => `<dialog class="guide" id="guide-${key}" aria-labelledby="guide-${key}-title"><span class="icon" aria-hidden="true">${logo(key)}</span><h2 class="ds-h2-card" id="guide-${key}-title">Your download has started. Allow it on ${name}:</h2>${steps(p, key)}<p class="fine">${WHY}</p><form method="dialog"><button class="btn primary">Got it</button></form></dialog>`).join('')}`;

// Changes whenever the look or the movement does.
const VERSION = createHash('sha1').update(readFileSync('site/styles.css')).update(readFileSync('site/motion.js')).update(readFileSync('site/feedback.js')).update(readFileSync('site/analytics.js')).digest('hex').slice(0, 8);

export const page = (title, description, root, body) => `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<link rel="stylesheet" href="${root}styles.css?v=${VERSION}">
</head>
<body>
<p class="strip">${esc(SITE.announcement)}</p>
<div class="progress" aria-hidden="true"></div>
<header><a class="brand" href="${root}">${esc(SITE.name)}</a><nav><a href="${root}#apps">Apps</a><a href="${root}#web">Web apps</a><a href="${root}#tools">Developer tools</a></nav></header>
<main>
${body}
</main>
<footer>
<p>Desktop apps are free for personal use. <a href="${root}licence/">Licence</a> · <a href="${issue('business-licence', 'Business licence: ')}">Ask for a business licence</a> · <a href="${issue('bug', 'Problem: ')}">Report a problem</a></p>
<p>Made by Tanmay Saxena · <a href="https://tanmaysaxena.framer.website">tanmaysaxena.framer.website</a> · <a href="https://github.com/tanmaysaxena">GitHub</a></p>
</footer>
${['gsap', 'ScrollTrigger', 'SplitText'].map((n) => `<script src="${root}js/${n}.min.js" defer></script>`).join('')}<script src="${root}motion.js?v=${VERSION}" type="module"></script><script src="${root}feedback.js?v=${VERSION}" type="module"></script>${SITE.analytics ? `<script>window.PRJX_ANALYTICS_ID=${JSON.stringify(SITE.analytics)}</script><script src="${root}analytics.js?v=${VERSION}" defer></script>` : ''}
</body>
</html>
`;

/** A Material Design icon (Apache-2.0), drawn into the page. A card without one stops the build. */
const icon = (name) => {
  if (!name) throw new Error('A card has no icon.');
  return `<span class="icon" aria-hidden="true">${readFileSync(createRequire(import.meta.url).resolve(`@material-design-icons/svg/round/${name}.svg`), 'utf8')}</span>`;
};

/** Every card on the site: Camo's raised surface, grain, pointer light and light sweep. */
export const card = (inside, href, extra = '') => {
  const tag = href ? 'a' : 'div';
  return `<li><${tag} class="card card-fx light-sweep-host${extra}"${href ? ` href="${href}"` : ''}>${inside}<span class="light-sweep" aria-hidden="true"></span></${tag}></li>`;
};

export const heading = (text) => `<h2 class="ds-h1-section heading split">${esc(text)}</h2>`;

const logButton = (p) => `<button class="log" type="button" data-log="${p.slug}" aria-haspopup="dialog">Changelog<span class="sr"> of ${esc(p.name)}</span></button>`;

/**
 * The bottom sheet behind a Changelog button, made of Camo's own pieces (scrim, floating Close pill, glass card): one
 * fold for each version, the newest one open. Folds of one `name` open one at a time.
 */
const logDialog = (p, versions) => `<dialog class="changes" id="log-${p.slug}" aria-labelledby="log-${p.slug}-title"><div class="scrim-modal changes-scrim" aria-hidden="true"></div><div class="changes-panel"><form method="dialog"><button class="control-glass ds-ui-accent-md ds-sheet-close" autofocus>Close</button></form><div class="surface-glass ds-sheet-inset ds-sheet-auto changes-card"><h2 class="ds-h2-card" id="log-${p.slug}-title">${esc(p.name)}: changelog</h2>${versions.map((v, i) =>
  `<details name="log-${p.slug}"${i ? '' : ' class="accordion-open-glass" open'}><summary>${esc(v.version)} · <time datetime="${v.date}">${day(v.date)}</time></summary><div class="note">${v.html}</div></details>`).join('')}</div></div></dialog>`;

/** The app's own icon where there is one in assets/, else its symbol. */
const mark = (p, root) => (existsSync(`site/assets/icon-${p.slug}.svg`)
  ? `<img class="mark" src="${root}assets/icon-${p.slug}.svg" alt="" width="56" height="56">`
  : icon(p.icon));

/** Up to three of an app's screens, laid over one another. A developer tool's card has no pictures. */
const collage = (p, root) => {
  const seen = p.kind === 'app' || p.kind === 'web' ? [p.hero, ...(p.show ?? [])].filter(Boolean).slice(0, 3) : [];
  return seen.length
    ? `<div class="shots n${seen.length}" aria-hidden="true">${seen.map((s) => `<img class="${s.phone ? 'phone' : ''}" src="${root}assets/${esc(s.src ?? s.img)}" alt="" width="${s.size[0]}" height="${s.size[1]}" loading="lazy">`).join('')}</div>`
    : '';
};

/**
 * A card for a product: its icon and version, its name, its facts, its screens and a last row of its own. The name is
 * the link, stretched over the whole card; the changelog button in the last row sits above it.
 */
const productCard = (p, root, stats, versions) => {
  const href = `${root}${p.slug}/`;
  const foot = versions?.length
    ? `<button class="chip" type="button" data-log="${p.slug}" aria-haspopup="dialog"><span class="word">Changelog</span><span class="sr"> of ${esc(p.name)}</span><i class="out" aria-hidden="true"></i></button>`
    : '<span class="chip" aria-hidden="true">Open<i class="out"></i></span>';
  return card(`<div class="top">${mark(p, root)}<p class="ver">${p.version ? `<b>v${esc(p.version)}</b>` : ''}${p.status ? `<span class="ds-cap-label">${esc(p.status)}</span>` : ''}</p></div>
<h3 class="name"><a class="stretch" href="${href}">${esc(p.name)}</a></h3>${p.card ? `<p class="stats blurb"><span>${esc(p.card)}</span></p>` : statsLine(stats[p.slug])}
${collage(p, root)}
<div class="foot">${foot}</div>`, '', ' linked product');
};

const cards = (kind, root, stats, logs) => `<ul class="cards shelf">${PRODUCTS.filter((p) => p.kind === kind).map((p) => productCard(p, root, stats, logs[p.slug])).join('')}</ul>`;

const pairs = (list, extra = '') => `<ul class="cards${extra}">${list.map(([t, d, i]) => card(`${icon(i)}<h3 class="ds-h2-card">${esc(t)}</h3><p>${esc(d)}</p>`)).join('')}</ul>`;

/** `stats`: what fetchStats returned. `logs`: what fetchChangelogs returned. */
export function home(stats = {}, logs = {}) {
  return page(`${SITE.name}: ${SITE.tagline}`, SITE.intro, './', `<section class="hero center"><h1 class="ds-display-hero split">${esc(SITE.tagline)}</h1><p class="intro">${esc(SITE.intro)}</p></section>
<section id="apps">${heading('Apps')}${cards('app', './', stats, logs)}</section>
<section id="web">${heading('Web apps')}<p class="why">Nothing to install: they open in your browser.</p>${cards('web', './', stats, logs)}</section>
<section id="data">${heading('Scripture data behind Omni')}${cards('data', './', stats, logs)}</section>
<section id="tools">${heading('Developer tools')}<p class="why">Skills packages are free forever for individuals and noncommercial use.</p>${cards('tool', './', stats, logs)}</section>
${PRODUCTS.filter((p) => logs[p.slug]?.length).map((p) => logDialog(p, logs[p.slug])).join('')}`);
}

/** A screenshot in a window frame. It opens full size, which helps on a phone. */
/**
 * A screen with a film playing behind the app's controls. `crop` is the part of the 1280 × 720 picture this screen
 * shows, so a close-up shows the same part of the film as the still it replaces. `panes` are where the app's glass
 * panels sit: each blurs the film under it.
 */
const FILM = 'sintel_trailer-720p.mp4';
const live = ({ ui, panes, crop: [x, y, cw, ch] }, alt, [w, h]) => {
  const pc = (v, of) => `${+((v / of) * 100).toFixed(3)}%`;
  return `<div class="screen" role="img" aria-label="${esc(alt)}" style="aspect-ratio:${w}/${h}"><video class="film" src="../assets/${FILM}#t=12" muted loop playsinline preload="metadata" aria-hidden="true" style="left:${pc(-x, cw)};top:${pc(-y, ch)};width:${pc(1280, cw)};height:${pc(720, ch)}"></video>${panes.map(([px, py, pw, ph]) =>
    `<span class="pane" style="left:${pc(px, w)};top:${pc(py, h)};width:${pc(pw, w)};height:${pc(ph, h)}"></span>`).join('')}<img src="../assets/${esc(ui)}" alt="" width="${w}" height="${h}"></div>`;
};

const frame = (name, src, alt, [w, h], { phone, eager, film } = {}) => film ? `<figure class="window"><figcaption aria-hidden="true"><i></i><i></i><i></i><span>${esc(name)}</span></figcaption>${live(film, alt, [w, h])}</figure>` : `<figure class="window${phone ? ' phone' : ''}"><figcaption aria-hidden="true"><i></i><i></i><i></i><span>${esc(name)}</span></figcaption><a href="../assets/${esc(src)}"><img src="../assets/${esc(src)}" alt="${esc(alt)}" width="${w}" height="${h}"${eager ? '' : ' loading="lazy"'}></a></figure>`;

const stage = (p) => (p.hero
  ? `<div class="stage"><div class="tilt">${frame(p.name, p.hero.src, p.hero.alt, p.hero.size, { eager: true, film: p.hero.live })}<p class="caption">${esc(p.hero.note)}</p></div></div>`
  : p.flow ? `<section>${heading('How it runs')}${pairs(p.flow)}</section>` : '');

/** Picture and benefit, side by side, the sides taking turns. */
const rows = (p) => (p.show ?? []).map((s) => `<section class="feature${s.phone ? ' narrow' : ''}">
<div><span class="eyebrow ds-cap-label">${esc(s.eyebrow)}</span><h2 class="ds-h1-section split">${esc(s.title)}</h2><p>${esc(s.text)}</p><ul>${s.points.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div>
${frame(p.name, s.img, s.alt, s.size, { phone: s.phone, film: s.live })}
</section>`).join('\n');

/** The web app of the feedback sheet (feedback/Code.gs). With none there is no form. */
const FEEDBACK_URL = process.env.FEEDBACK_URL ?? SITE.feedback ?? '';

const feedback = (p) => (FEEDBACK_URL ? `<section class="story">${heading('Tell us')}<p>Something broke, or you have an idea? It comes straight to us.</p><p><button class="btn" type="button" data-feedback aria-haspopup="dialog">Send feedback</button></p></section>
<dialog class="guide feedback" id="feedback" aria-labelledby="feedback-title" data-url="${esc(FEEDBACK_URL)}" data-product="${p.slug}" data-version="${esc(p.version ?? '')}"><form novalidate>
<h2 class="ds-h2-card" id="feedback-title">Send feedback about ${esc(p.name)}</h2>
<fieldset><legend class="sr">What kind</legend>${[['broke', 'Something broke'], ['idea', 'Idea'], ['like', 'I like this']].map(([v, t]) => `<label><input type="radio" name="type" value="${v}" required><span>${t}</span></label>`).join('')}</fieldset>
<label>What happened, or what would help?<textarea name="message" rows="5" maxlength="4000" required></textarea></label>
<label>Your email (required, so we can reply)<input type="email" name="email" autocomplete="email" placeholder="you@example.com" required></label>
<p class="error" role="alert"></p>
<label class="sr" aria-hidden="true">Leave this empty<input type="text" name="website" tabindex="-1" autocomplete="off"></label>
<p class="fine">Sent with it: this page, your browser, system, language and screen size. <a href="../privacy/feedback/">What happens to it</a></p>
<p role="status"></p>
<div class="row"><button class="btn" type="button" data-close>Close</button><button class="btn primary" type="submit" disabled>Send</button></div>
</form></dialog>` : '');

export function product(p, stats = {}, versions = []) {
  const soon = p.status === 'Coming soon';
  const visit = p.kind === 'web' || p.kind === 'data';
  const get = (p.kind === 'app'
    ? downloads(p)
    : visit ? `<div class="row"><a class="btn primary" href="${esc(p.link.url)}">${esc(p.link.label)}</a></div>`
    : `<pre><code>${esc(p.install)}</code></pre><div class="row"><a class="btn primary" href="${esc(p.link.url)}">${esc(p.link.label)}</a></div>`)
    + (versions.length ? `<p class="log-line">${logButton(p)}</p>` : '');
  return page(`${p.name}: ${p.line}`, p.pitch, '../', `<section class="hero center">
<h1 class="ds-display-hero split">${esc(p.name)}</h1>
${p.status ? `<span class="tag ds-cap-label${soon ? ' off' : ''}">${esc(p.status)}${p.version ? ` · ${esc(p.version)}` : ''}</span>` : ''}<p class="line">${esc(p.line)}</p><p>${esc(p.pitch)}</p>${statsLine(stats)}
${get}
${p.market && hasMarketplace() ? `<p class="allow"><a href="${esc(p.market.url)}">${esc(p.market.label)}</a></p>` : ''}
${soon ? `<p class="more"><a href="${issue('interest', `Tell me when ${p.name} is ready`)}">Ask to be told when it is ready</a></p>` : ''}
</section>
${stage(p)}
${p.highlights ? `<section class="highlights">${heading(p.highlights.title)}${pairs(p.highlights.items)}</section>` : ''}
${rows(p)}
<section>${heading('What you can do')}${pairs(p.features, ' reveal')}</section>
<section>${heading('Made for')}${pairs(p.uses, ' reveal')}</section>
<section class="story">${heading('How it is built')}<p class="line lit">${esc(p.story)}</p></section>
${p.kind === 'app' && !soon ? installGuide(p) : ''}
${p.licence ? `<section class="story">${heading('Licence')}<p>${esc(p.licence)}</p></section>` : ''}
<section class="cta card card-fx">${icon(soon ? 'schedule' : visit ? 'open_in_new' : 'download')}<h2 class="ds-h1-section split">${soon ? 'Want it when it lands?' : 'Ready to try it?'}</h2>${soon ? `<div class="row"><a class="btn primary" href="${issue('interest', `Tell me when ${p.name} is ready`)}">Register interest</a></div>` : get}</section>
${visit ? '' : feedback(p)}
${versions.length ? logDialog(p, versions) : ''}`);
}

export async function build() {
  const [stats, logs] = await Promise.all([fetchStats(PRODUCTS), fetchChangelogs(PRODUCTS)]);
  rmSync(OUT, { recursive: true, force: true });
  const write = (dir, html) => { mkdirSync(`${OUT}/${dir}`, { recursive: true }); writeFileSync(`${OUT}/${dir}index.html`, html); };
  write('', home(stats, logs));
  for (const p of PRODUCTS) write(`${p.slug}/`, product(p, stats[p.slug], logs[p.slug]));
  writeMarketplace(OUT);
  write('licence/', page(`Licence: ${SITE.name}`, 'The terms for the apps on this site.', '../', `<section><h1 class="ds-h1-section">Licence</h1><pre class="wrap">${esc(readFileSync('LICENSE', 'utf8'))}</pre></section>`));
  // Asked for by the Chrome Web Store. The same words as docs/privacy-extension.md in Haul's own repository.
  write('haul/privacy/', page('Privacy: Haul capture', 'What the Haul capture browser extension reads and where it goes.', '../../', `<section><h1 class="ds-h1-section">Privacy: Haul capture</h1>
<p>Haul capture hands downloads from your browser to the Haul app on the same computer.</p>
<h2>What it reads</h2><p>Only to do that: the address of a file or video you download, the page it came from, the page’s title and tags, your browser’s user agent, and the cookies for the file’s site so a signed-in download works. It also notices which video files a page loads, to offer them: it looks at the first few hundred characters of what the page’s own player fetches, to tell whether that is a video’s playlist, and keeps only the address if it is. It reads a page’s links when you ask to download all of them, and its rating label to tell whether the site is marked adult.</p>
<h2>Where it goes</h2><p>Only to the Haul app on your computer. The extension sends nothing to us or to anyone else. Haul then fetches the file from the site it came from.</p>
<h2>What is kept</h2><p>Your settings, in the browser. Haul keeps your list of downloads on your computer.</p>
<p>No selling, advertising, analytics or remote code.</p>
<p>Haul capture’s use of information received from Chrome APIs complies with the Chrome Web Store User Data Policy, including the Limited Use requirements.</p>
<p>Questions: <a href="https://github.com/${SITE.repo}/issues">open an issue</a>. Last updated 31 December 2026.</p></section>`));
  write('privacy/analytics/', page('Privacy: visitor counting', 'What is counted on our websites and in our apps.', '../../', `<section><h1 class="ds-h1-section">Privacy: visitor counting</h1>
<p>We count visits with Google Analytics, so that we know what is used and worth working on. Google processes it for us.</p>
<h2>On the websites</h2><p>In Europe, only after you press Accept; elsewhere, from your first visit. Google sets cookies and records the pages you open, your country (worked out from your network address), your browser and device, and these presses: a download, a game you open, a changelog, feedback and links that lead elsewhere. On a game’s page: that you started it, and whether you stayed 1, 5 or 15 minutes.</p>
<p>In Europe, decline and nothing is loaded from Google. To change your answer, clear this site’s data in your browser. Anywhere, blocking cookies or using Google’s <a href="https://tools.google.com/dlpage/gaoptout">opt-out add-on</a> stops it.</p>
<h2>In our apps</h2><p>Installed copies send counts when they start and on each new day they stay open: the app and its version, your operating system, the country your computer is in (from its time zone and region settings), how long the app was in use and how much it did (for Haul: time downloading, downloads finished and failed; for Story Maker: episodes exported; for VLX: time playing and files started). They carry a random number made on your computer, and no file names, addresses or titles. Switch it off in the app’s Settings.</p>
<h2>What we do not do</h2><p>No advertising, no selling, and nothing that names you.</p>
<p>Questions: <a href="https://github.com/${SITE.repo}/issues">open an issue</a>. Last updated 31 December 2026.</p></section>`));
  write('privacy/feedback/', page('Privacy: feedback', 'What is sent with your feedback and where it goes.', '../../', `<section><h1 class="ds-h1-section">Privacy: feedback</h1>
<p>Feedback is sent only when you press Send, from our apps or from a product’s page here.</p>
<h2>What is sent</h2><p>Your message, the kind you chose and your email address. With it: the product and its version, your operating system, language and screen size, the screen or page you were on, and a random number made for this installation or browser.</p>
<p>From an app it also includes facts that help us repeat a problem: memory, processor, display and disk space, time zone, settings, browser versions, and for downloads that failed their type, size range, progress and error. File names, file paths and full links are not sent.</p>
<h2>Site addresses</h2><p>When you report that something broke, the address of the site concerned is sent with it, such as https://example.com: the site of a failed download, of one your browser’s download was not taken from in the last week, and of any download you pick. There is no separate tick box, because some sites need their own handling. This can include sites you would call private. If you would rather not send them, choose another kind of feedback or do not send it.</p>
<h2>Errors and pictures</h2><p>Recent error messages from the app, with web addresses, file paths, file names and email addresses taken out first; a picture of the app’s window as it is now; and, if something failed in the last day, one from that moment. They are attached for you when you report that something broke, and only on your tick for anything else. You can look at them and untick them before sending. A picture shows whatever was on the window, which can include file names.</p>
<h2>Where it goes</h2><p>To a private Google Sheet and Drive folder of ours. Google stores it for us. It is not sold, shared or used for advertising.</p>
<h2>Why, and for how long</h2><p>To fix what is broken, decide what to build and reply to you. It is kept while it is useful for that.</p>
<h2>Seeing or deleting it</h2><p>Send feedback from the same email address saying what you want done, and we will do it.</p>
<p>Last updated 31 December 2026.</p></section>`));
  // Tailwind builds Camo's stylesheet and the page layout into one file.
  const tailwind = createRequire(import.meta.url).resolve('@tailwindcss/cli/package.json').replace('package.json', 'dist/index.mjs');
  execFileSync(process.execPath, [tailwind, '-i', 'site/styles.css', '-o', `${OUT}/styles.css`, '--minify'], { stdio: ['ignore', 'ignore', 'inherit'] });
  // Camo asks for /textures/...; the site lives under a folder, so point at the copy beside the stylesheet.
  writeFileSync(`${OUT}/styles.css`, readFileSync(`${OUT}/styles.css`, 'utf8').replaceAll('url(/textures/', 'url(textures/'));
  cpSync('site/motion.js', `${OUT}/motion.js`);
  cpSync('site/feedback.js', `${OUT}/feedback.js`);
  cpSync('site/analytics.js', `${OUT}/analytics.js`);
  cpSync('site/fonts', `${OUT}/fonts`, { recursive: true });
  for (const file of ['gsap', 'ScrollTrigger', 'SplitText']) {
    cpSync(createRequire(import.meta.url).resolve(`gsap/dist/${file}.min.js`), `${OUT}/js/${file}.min.js`);
  }
  cpSync(createRequire(import.meta.url).resolve('@prjx/camo-tokens/assets/paper-grain.webp'), `${OUT}/textures/paper-grain.webp`);
  cpSync('site/assets', `${OUT}/assets`, { recursive: true });
  // The list Haul's marketplace reads. An edit pushed here reaches every copy without a new version.
  cpSync('site/haul', `${OUT}/haul`, { recursive: true });
  // The signed file that installed copies of VLX read. scripts/publish-vlx.mjs writes it; there is none before the first such release.
  if (existsSync('site/vlx')) cpSync('site/vlx', `${OUT}/vlx`, { recursive: true });
  // The list installed public copies of Story Maker read; none before scripts/publish-story.mjs has run once.
  if (existsSync('site/story-maker/update')) cpSync('site/story-maker/update', `${OUT}/story-maker/update`, { recursive: true });
  writeFileSync(`${OUT}/.nojekyll`, '');
}

if (process.argv[1]?.endsWith('build.mjs')) await build();
