// How Haul is pictured for Product Hunt (engine: the ph-launch skill). Screens come from the current app with made-up data,
// through the capture base Haul keeps in .app-state/_base; the slides wear this website's stylesheet.
import { spawn, spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const releases = path.resolve(import.meta.dirname, '..', '..');
const app = path.resolve(process.env.HAUL_APP ?? path.join(releases, '..', 'idm-personal'));
const at = 'http://127.0.0.1:47813/';

const nav = async ({ b }, label) => {
  const found = await b.run(`(() => { const e = [...document.querySelectorAll('button, a')].find((e) => e.textContent.replace(/\\s+/g, ' ').trim().startsWith(${JSON.stringify(label)})); e?.click(); return !!e; })()`);
  if (!found) throw new Error(`Haul has no "${label}" to press.`);
  await b.sleep(1200);
};
// A button by what it says or is labelled, in the open dialog if there is one.
const press = async ({ b }, label) => {
  const found = await b.run(`(() => { const top = [...document.querySelectorAll('dialog[open]')].at(-1) ?? document; const e = [...top.querySelectorAll('button')].find((e) => !e.disabled && (e.getAttribute('aria-label') || e.textContent).replace(/\\s+/g, ' ').trim().startsWith(${JSON.stringify(label)})); e?.click(); return !!e; })()`);
  if (!found) throw new Error(`Haul has no "${label}" to press.`);
  await b.sleep(1500);
};

/** The website's own feature cards, from its built Haul page: list 0 is the highlights, list 1 "What you can do". */
const cards = (list, which) => {
  const items = readFileSync(path.join(releases, 'dist', 'haul', 'index.html'), 'utf8').match(/<ul class="cards[^"]*">[\s\S]*?<\/ul>/g)[list].match(/<li[\s\S]*?<\/li>/g);
  return `<ul class="cards">${(which ?? [...items.keys()]).map((i) => items[i]).join('')}</ul>`;
};

export default {
  icon: path.join(app, 'brand', 'app-icon.svg'),
  gradient: '#0d3d06,#030d02',
  async style() {
    await (await import(pathToFileURL(path.join(releases, 'site', 'build.mjs')).href)).build();
    return path.join(releases, 'dist', 'styles.css');
  },
  async prepare({ b, scratch }) {
    const base = path.join(app, '.app-state', '_base');
    const built = spawnSync(process.execPath, [path.join(base, 'build.mjs')], { cwd: app, env: { ...process.env, SHOTS: scratch }, stdio: 'inherit', windowsHide: true });
    if (built.status) throw new Error('Haul did not build.');
    const server = spawn('python', [path.join(base, 'serve.py'), '47813', path.join(scratch, 'site')], { stdio: 'ignore', windowsHide: true });
    await b.send('Page.addScriptToEvaluateOnNewDocument', { source: readFileSync(path.join(scratch, 'host.js'), 'utf8') });
    await b.go(at, 1500);
    await b.run('localStorage.clear()');
    await b.go(at, 2000);
    await b.run(`(async () => { await window.__host.seed(); await window.__host.send({ type: 'settings', patch: { firstRunDone: true } }); })()`);
    await b.sleep(1000);
    return () => server.kill();
  },
  slides: [
    { name: '1-downloads', eyebrow: 'Downloads', head: 'Downloads that finish, where you want them', screen: (c) => nav(c, 'All downloads') },
    { name: '2-watch', eyebrow: 'Watch', head: 'Press play while it is still downloading', screen: async (c) => { await nav(c, 'Watch'); await nav(c, 'My titles'); } },
    { name: '3-browsers', eyebrow: 'Your browser', head: 'Click in your browser, land in Haul', screen: (c) => nav(c, 'Browsers') },
    { name: '4-grabber', eyebrow: 'Site grabber', head: 'List a page’s files, tick what you want', screen: async (c) => {
      await nav(c, 'Site grabber');
      await c.b.run(`(() => { const e = document.querySelector('main input[type=url]'); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(e, 'https://example.com/gallery'); e.dispatchEvent(new Event('input', { bubbles: true })); })()`);
      await press(c, 'Explore');
      // Start at the form, with no half line above it: the page needs more below it to scroll that far.
      await c.b.run(`(() => { const main = document.querySelector('main'); main.style.paddingBottom = '400px'; let card = [...main.querySelectorAll('label')].find((l) => l.textContent.startsWith('Start address')); while (card.parentElement !== main && getComputedStyle(card).borderTopWidth === '0px') card = card.parentElement; card.style.scrollMarginTop = '16px'; card.scrollIntoView({ block: 'start' }); })()`);
      await c.b.sleep(500);
    } },
    { name: '5-cast', eyebrow: 'Cast · Windows, with VLX', head: 'Send it to your TV', screen: async (c) => {
      await nav(c, 'All downloads');
      await c.b.run(`window.__host.flags.play = 'new'`);
      await press(c, 'Play evening-over');
      await press(c, 'Cast to TV');
    } },
    { name: '6-highlights', eyebrow: 'Haul', head: 'From click to couch, in one app', html: () => cards(0) },
    { name: '7-features', eyebrow: 'Haul', head: 'Built for downloads that go wrong', html: () => cards(1, [0, 1, 3, 4, 6, 7]) },
  ],
};
