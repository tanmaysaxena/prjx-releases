// Makes the public edition of Story Maker in a throwaway copy. The app's own repository is only read.
//   node editions/story-maker.mjs <path to Story Maker> <empty output folder>
// Rules:
//   1. Only sounds whose own record says CC0 are copied. Anything unverified, or licensed for use but not for
//      sharing inside a tool, is left out. So is every adult sound, whatever its licence (adult.mjs).
//   2. The walkthrough runs on shepherd-x (MIT) in place of Shepherd.js (AGPL-3.0).
//   3. It says it is the public edition, so it updates from the download site and not from the owner's own folder.
// Nothing else changes.
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { cleanTaxonomy, isAdult } from './adult.mjs';

const [source, target] = process.argv.slice(2).map((p) => resolve(p));
if (!source || !target) throw new Error('usage: node editions/story-maker.mjs <Story Maker> <empty output folder>');
if (target.startsWith(source)) throw new Error('the output folder must be outside the app repository');
mkdirSync(target, { recursive: true });
if (readdirSync(target).length) throw new Error(`${target} is not empty`);

const git = (args, options = {}) => execFileSync('git', ['-C', source, ...args], { maxBuffer: 2 ** 31 - 1, ...options });
/** The committed bytes of many files at once: far quicker than one file at a time. */
function read(files) {
  const out = git(['cat-file', '--batch'], { input: files.map((f) => `HEAD:${f}\n`).join('') });
  let at = 0;
  return files.map((f) => {
    const end = out.indexOf(10, at);
    const size = Number(out.subarray(at, end).toString().split(' ')[2]);
    if (!Number.isFinite(size)) throw new Error(`cannot read ${f}`);
    const bytes = out.subarray(end + 1, end + 1 + size);
    at = end + size + 2;
    return bytes;
  });
}
const put = (file, bytes) => { mkdirSync(dirname(join(target, file)), { recursive: true }); writeFileSync(join(target, file), bytes); };

const all = git(['ls-files', '-z'], { encoding: 'utf8' }).split('\0').filter(Boolean);
const code = all.filter((f) => !f.startsWith('library/'));
read(code).forEach((bytes, i) => put(code[i], bytes));

// Rule 1: an allow list, so a sound with a missing or new kind of licence stays out.
const records = all.filter((f) => f.startsWith('library/') && f.endsWith('.json') && f.split('/').length > 2);
const contents = read(records);
const kept = records.filter((f, i) => { const r = JSON.parse(contents[i]); return (r.licence ?? r.license) === 'CC0' && !isAdult(f, r); });
const stems = new Set(kept.map((f) => f.slice(0, -'.json'.length)));
const sounds = all.filter((f) => f.startsWith('library/') && (f === 'library/taxonomy.json' || stems.has(f.replace(/\.[^./]+$/, ''))));
for (let i = 0; i < sounds.length; i += 400) {
  const batch = sounds.slice(i, i + 400);
  read(batch).forEach((bytes, j) => put(batch[j], bytes));
}
put('library/taxonomy.json', Buffer.from(`${JSON.stringify(cleanTaxonomy(JSON.parse(readFileSync(join(target, 'library/taxonomy.json'), 'utf8'))), null, 2)}\n`));
console.log(`sounds: ${kept.length} of ${records.length} kept (CC0, nothing adult)`);

// Rule 2: the same tour, on shepherd-x. Every replacement must find its text, or the build stops.
function change(file, from, to) {
  const path = join(target, file);
  const text = readFileSync(path, 'utf8');
  if (!text.includes(from)) throw new Error(`${file}: expected ${from}`);
  writeFileSync(path, text.replaceAll(from, to));
}
change('src/web/ui/tour.ts', "'shepherd.js/dist/css/shepherd.css'", "'shepherd-x/css'");
change('src/web/ui/tour.ts', "from 'shepherd.js'", "from 'shepherd-x'");
change('src/web/styles.css', '.shepherd-', '.sx-');
change('src/web/editor/Editor.tsx', '.shepherd-element', '.sx-element');
const manifest = JSON.parse(readFileSync(join(target, 'package.json'), 'utf8'));
delete manifest.dependencies['shepherd.js'];
// Rule 3.
manifest.storyEdition = 'public';
manifest.dependencies['shepherd-x'] = 'github:tanmaysaxena/shepherd-x#v1.0.0';
writeFileSync(join(target, 'package.json'), `${JSON.stringify(manifest, null, 2)}\n`);

// The pinned FFmpeg is fetched once and not committed; reuse the copy already on this computer.
if (existsSync(join(source, 'vendor/ffmpeg'))) cpSync(join(source, 'vendor/ffmpeg'), join(target, 'vendor/ffmpeg'), { recursive: true });
console.log(`public edition ready in ${target}`);
