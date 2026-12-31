// Makes the public edition of VLX in a throwaway copy. The app's own repository is only read.
//   node editions/vlx.mjs <path to VLX> <empty output folder> [<commit>, in place of the one in vlx-engine.json]
// Rules:
//   1. The video engine (libmpv and FFmpeg) is our own LGPL build, published with its source (editions/vlx-engine.json).
//   2. Every licence text of what is inside the engine ships with the installer.
// Only the committed code is taken. No feature changes.
import { execFileSync } from 'node:child_process';
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const [source, target] = process.argv.slice(2).map((p) => resolve(p));
if (!source || !target) throw new Error('usage: node editions/vlx.mjs <VLX> <empty output folder>');
if (target.startsWith(source)) throw new Error('the output folder must be outside the app repository');
mkdirSync(target, { recursive: true });
if (readdirSync(target).length) throw new Error(`${target} is not empty`);

const engine = JSON.parse(readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'vlx-engine.json'), 'utf8'));
const commit = process.argv[4] ?? engine.commit;
// A clone, not a copy of the folder: uncommitted work stays where it is.
execFileSync('git', ['clone', '-q', '--no-hardlinks', source, target]);
execFileSync('git', ['-C', target, 'checkout', '-q', commit]);
execFileSync('git', ['-C', target, 'remote', 'remove', 'origin']);

const file = (name) => join(target, name);
const read = (name) => readFileSync(file(name), 'utf8');
/** Every replacement must find its text, or the build stops. */
function change(name, from, to) {
  const text = read(name);
  const next = text.replace(from, () => to);
  if (next === text) throw new Error(`${name}: expected ${from}`);
  writeFileSync(file(name), next);
}

const release = `https://github.com/tanmaysaxena/prjx-releases/releases/download/${engine.tag}`;
const manifest = JSON.parse(read('engine/manifest.json'));
for (const entry of manifest) {
  const own = engine.files[entry.name];
  if (own) Object.assign(entry, { version: own.version, url: `${release}/${own.file}`, sha256: own.sha256 });
}
writeFileSync(file('engine/manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);

// The public's copies count as VLX; the owner's own count apart.
change('src-tauri/src/usage.rs', 'const ITEM: &str = "vlx-local";', 'const ITEM: &str = "vlx";');
change('THIRD_PARTY_LICENSES.md', 'builds: https://github.com/zhongfly/mpv-winbuild |', `built for this edition: ${release.replace('download', 'tag')} |`);
change('THIRD_PARTY_LICENSES.md', 'builds: https://github.com/BtbN/FFmpeg-Builds |', `built for this edition: ${release.replace('download', 'tag')} |`);
change('THIRD_PARTY_LICENSES.md', /Before any public release:[\s\S]*?before any sale\.\r?\n/,
  `The source that matches libmpv, FFmpeg, FluidSynth and its libraries, libmpv-wrapper, zeroconf, cryptography and
pydantic_core, and the way the engine was built, are at ${release.replace('download', 'tag')}.
The licence texts of the libraries inside the engine are in engine-licences.zip, next to this file.
FFmpeg in this edition has no OpenH264.

Microsoft C runtime (vcruntime140.dll and vcruntime140_1.dll in cast/): Microsoft Distributable Code, copyrighted by Microsoft
Corporation. The files come with the Windows build of CPython, unchanged, and are for use on Windows with VLX only. By using them you
agree to Microsoft's licence terms for them: do not change them or their notices, do not reverse engineer them, and do not pass them on
apart from a program that needs them. See also "Microsoft Distributable Code" in cast/licences/CPython.txt.
`);
change('src-tauri/tauri.conf.json', '"../THIRD_PARTY_LICENSES.md": "THIRD_PARTY_LICENSES.md"',
  '"../THIRD_PARTY_LICENSES.md": "THIRD_PARTY_LICENSES.md",\n      "../engine-licences.zip": "engine-licences.zip"');
console.log(`public edition ready in ${target}. Before building, put engine-licences.zip from ${engine.tag} beside package.json.`);
