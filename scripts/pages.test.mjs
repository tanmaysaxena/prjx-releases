// The product pages in a real browser: words and picture keep their places, and a picture arrives without a jump.
// Needs the owner's headless Chrome helper, and is skipped where there is none.
import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { pathToFileURL } from 'node:url';
import { build } from '../site/build.mjs';
import { PRODUCTS } from '../site/products.mjs';

const helper = process.env.CDP_HELPER ?? path.join(os.homedir(), '.claude/skills/chrome-cdp-check/cdp.mjs');
const dist = path.resolve(import.meta.dirname, '..', 'dist');
const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.png': 'image/png', '.svg': 'image/svg+xml' };

const BOXES = `[...document.querySelectorAll('.feature')].map((f) => { const t = f.querySelector(':scope > div').getBoundingClientRect(); const p = f.querySelector('.window').getBoundingClientRect(); return { textTop: t.top, textBottom: t.bottom, textLeft: t.left, textRight: t.right, top: p.top, bottom: p.bottom, left: p.left, right: p.right }; })`;

test('show sections stay whole and their pictures arrive smoothly', { skip: !existsSync(helper) && 'no Chrome helper here', timeout: 600000 }, async () => {
  await build();
  const server = createServer((req, res) => {
    let file = path.join(dist, path.normalize(decodeURIComponent(req.url.split('?')[0])));
    try {
      if (statSync(file).isDirectory()) file = path.join(file, 'index.html');
      res.writeHead(200, { 'content-type': types[path.extname(file)] ?? 'application/octet-stream' }).end(readFileSync(file));
    } catch { res.writeHead(404).end(); }
  });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  const { open } = await import(pathToFileURL(helper).href);
  const b = await open({ width: 1280, height: 800 });
  const at = (slug) => `http://127.0.0.1:${server.address().port}/${slug}/`;
  try {
    for (const p of PRODUCTS.filter((x) => x.show?.length)) {
      // Without motion first: where things are laid out.
      await b.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
      for (const width of [1280, 900, 390]) {
        await b.send('Emulation.setDeviceMetricsOverride', { width, height: 800, deviceScaleFactor: 1, mobile: false });
        await b.go(at(p.slug), 1500);
        for (const [i, s] of (await b.run(BOXES)).entries()) {
          const where = `${p.slug}, show section ${i + 1} at ${width}px`;
          if (width > 800) {
            assert.ok(s.textTop < s.bottom && s.top < s.textBottom, `${where}: words and picture are not side by side`);
            assert.ok(s.textRight <= s.left || s.right <= s.textLeft, `${where}: words and picture overlap`);
          } else {
            assert.ok(s.textBottom <= s.top && s.top - s.textBottom < 40, `${where}: the picture does not follow its words`);
          }
          assert.ok(s.left >= -1 && s.right <= width + 1, `${where}: the picture runs off the screen`);
        }
      }
      // With motion: scroll past, and the picture never changes size or opacity in one leap.
      await b.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] });
      await b.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
      await b.go(at(p.slug), 2500);
      const top = await b.run(`document.querySelector('.feature').getBoundingClientRect().top + scrollY`);
      let last;
      for (let share = 105; share >= 20; share -= 5) {
        await b.run(`scrollTo(0, ${top} - innerHeight * ${share} / 100)`);
        await b.sleep(900);
        const now = await b.run(`(() => { const w = document.querySelector('.feature .window'); return { width: w.getBoundingClientRect().width, opacity: Number(getComputedStyle(w).opacity) }; })()`);
        if (last) {
          assert.ok(Math.abs(now.width - last.width) < 40, `${p.slug}: the picture jumps from ${Math.round(last.width)}px to ${Math.round(now.width)}px wide`);
          assert.ok(Math.abs(now.opacity - last.opacity) < 0.35, `${p.slug}: the picture pops in (opacity ${last.opacity} to ${now.opacity})`);
        }
        last = now;
      }
      assert.ok(last.opacity > 0.99, `${p.slug}: the picture never fully arrives`);
    }
    assert.deepEqual(b.problems.filter((x) => x.startsWith('exception')), []);
  } finally {
    await b.close();
    server.close();
  }
});
