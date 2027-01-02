// Draws Haul's Product Hunt logo and gallery into launch/haul/images/, from the current app with made-up data.
//   node scripts/launch-images.mjs <path to Haul>
// The slides wear the website's own stylesheet: its gradient, faces and window frame.
// Uses the screen-capture base that Haul keeps in .app-state/_base (build, sample data), headless Chrome and Python.
import { spawn, spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { build } from '../site/build.mjs';

const app = path.resolve(process.argv[2] ?? path.join(import.meta.dirname, '..', '..', 'idm-personal'));
const base = path.join(app, '.app-state', '_base');
const out = path.resolve(import.meta.dirname, '..', 'launch', 'haul', 'images');
const scratch = path.join(path.parse(app).root, '.scratch', 'haul-launch');
mkdirSync(out, { recursive: true });

const built = spawnSync(process.execPath, [path.join(base, 'build.mjs')], { cwd: app, env: { ...process.env, SHOTS: scratch }, stdio: 'inherit', windowsHide: true });
if (built.status) process.exit(built.status);

const server = spawn('python', [path.join(base, 'serve.py'), '47813', path.join(scratch, 'site')], { stdio: 'ignore', windowsHide: true });
const { open } = await import(pathToFileURL(path.join(homedir(), '.claude/skills/chrome-cdp-check/cdp.mjs')).href);
const b = await open({ width: 1440, height: 810 });

const size = (width, height, deviceScaleFactor = 1) => b.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor, mobile: false });
const nav = async (label) => {
  const found = await b.run(`(() => { const e = [...document.querySelectorAll('button, a')].find((e) => e.textContent.replace(/\\s+/g, ' ').trim().startsWith(${JSON.stringify(label)})); e?.click(); return !!e; })()`);
  if (!found) throw new Error(`Haul has no "${label}" to press.`);
  await b.sleep(1200);
};

const slides = [
  { name: '1-downloads', eyebrow: 'Downloads', head: 'Downloads that finish, where you want them', at: async () => nav('All downloads') },
  { name: '2-watch', eyebrow: 'Watch', head: 'Press play while it is still downloading', at: async () => { await nav('Watch'); await nav('My titles'); } },
  { name: '3-browsers', eyebrow: 'Your browser', head: 'Click in your browser, land in Haul', at: async () => nav('Browsers') },
];

try {
  await size(1440, 810, 2);
  await b.send('Page.addScriptToEvaluateOnNewDocument', { source: readFileSync(path.join(scratch, 'host.js'), 'utf8') });
  await b.go('http://127.0.0.1:47813/', 1500);
  await b.run('localStorage.clear()');
  await b.go('http://127.0.0.1:47813/', 2000);
  await b.run(`(async () => { await window.__host.seed(); await window.__host.send({ type: 'settings', patch: { firstRunDone: true } }); })()`);
  await b.sleep(1000);
  for (const slide of slides) {
    await slide.at();
    slide.screen = path.join(scratch, `${slide.name}.png`);
    await b.shot(slide.screen);
  }
  if (b.problems.length) console.log(b.problems);

  const draw = async (file, width, height, html) => {
    const page = path.join(scratch, 'slide.html');
    writeFileSync(page, `<!doctype html><meta charset="utf-8"><style>*{box-sizing:border-box}body{margin:0;width:${width}px;height:${height}px;overflow:hidden}img{display:block}</style>${html}`);
    await size(width, height);
    await b.go(pathToFileURL(page).href, 800);
    await b.shot(path.join(out, file));
  };
  await build(); // dist/styles.css and its fonts
  const css = pathToFileURL(path.resolve(import.meta.dirname, '..', 'dist', 'styles.css')).href;
  for (const { name, eyebrow, head, screen } of slides) {
    // Room above the words; the window runs off the bottom edge.
    await draw(`${name}.png`, 1270, 760, `<link rel="stylesheet" href="${css}"><style>
      html body{padding:0;width:1270px;height:760px;overflow:hidden;background:linear-gradient(#0d3d06,var(--color-surface-base))}
      .words{padding-top:80px;text-align:center}.words .eyebrow{margin-bottom:12px;font-size:16px;letter-spacing:.18em;text-transform:uppercase}
      .words h2{margin:0;font-size:48px;line-height:58px;color:var(--color-content-primary)}
      .stage{margin:44px auto 0;width:1060px}.stage .window{box-shadow:0 24px 64px rgb(0 0 0 / .6)}.stage .window img{width:100%}</style>
      <div class="words"><span class="eyebrow ds-cap-label">${eyebrow}</span><h2 class="ds-h1-section">${head}</h2></div>
      <div class="stage"><figure class="window"><figcaption><i></i><i></i><i></i><span>Haul</span></figcaption><img src="${pathToFileURL(screen).href}"></figure></div>`);
  }
  await b.send('Emulation.setDefaultBackgroundColorOverride', { color: { r: 0, g: 0, b: 0, a: 0 } }); // see-through corners
  await draw('logo.png',240, 240, `<img width="240" height="240" src="${pathToFileURL(path.join(app, 'brand', 'app-icon.svg')).href}">`);
} finally {
  await b.close();
  server.kill();
}
rmSync(scratch, { recursive: true, force: true });
console.log('wrote', out);
