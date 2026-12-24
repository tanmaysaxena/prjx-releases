// Writes the notices that go with an installer, from a checkout of the app:
//   node scripts/notices.mjs <path to the app> <output file>
// Lists every Rust crate built into it and every JavaScript package built into the window, with their
// licence texts as shipped by their authors.
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { createRequire } from 'node:module';

const [haul, out] = process.argv.slice(2);
if (!haul || !out) throw new Error('usage: node scripts/notices.mjs <app folder> <output file>');

const texts = (dir) => readdirSync(dir, { withFileTypes: true })
  .filter((f) => f.isFile() && /^(licen[cs]e|copying|notice|unlicense)/i.test(f.name))
  .map((f) => readFileSync(join(dir, f.name), 'utf8').trim());

const tauri = existsSync(join(haul, 'src-tauri/Cargo.toml'));
const cargo = join(haul, tauri ? 'src-tauri/Cargo.toml' : 'engine/Cargo.toml');
const rust = existsSync(cargo);
const meta = !rust ? { packages: [] } : JSON.parse(execFileSync('cargo', ['metadata', '--format-version', '1', '--locked', '--manifest-path', cargo], { maxBuffer: 1 << 28 }));
const crates = meta.packages.filter((p) => p.source).map((p) => ({
  name: p.name, version: p.version, licence: p.license ?? `see ${p.license_file}`, url: p.repository ?? '', texts: texts(dirname(p.manifest_path)),
}));

const js = new Map();
function add(name, from) {
  const require = createRequire(from);
  let dir;
  for (const base of require.resolve.paths(name) ?? []) if (existsSync(join(base, name, 'package.json'))) { dir = join(base, name); break; }
  if (!dir) throw new Error(`cannot find ${name} from ${from}`);
  const p = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'));
  if (js.has(`${p.name}@${p.version}`)) return;
  js.set(`${p.name}@${p.version}`, { name: p.name, version: p.version, licence: p.license ?? 'see text', url: p.homepage ?? '', texts: texts(dir) });
  // realpath: pnpm keeps a package's own dependencies beside its real folder, not beside the link.
  for (const dep of Object.keys(p.dependencies ?? {})) add(dep, join(realpathSync(dir), 'package.json'));
}
const own = JSON.parse(readFileSync(join(haul, 'package.json'), 'utf8'));
for (const dep of Object.keys(own.dependencies)) add(dep, join(haul, 'package.json'));

const all = [...crates, ...[...js.values()]].sort((a, b) => a.name.localeCompare(b.name));
const block = (p) => `\n${'='.repeat(100)}\n${p.name} ${p.version}\nLicence: ${p.licence}\n${p.url}\n\n${p.texts.join('\n\n') || '(no licence file in the package; the licence named above applies)'}\n`;
const app = tauri ? 'VLX' : own.productName ?? (rust ? 'Haul' : 'Story Maker');
const extra = tauri
  ? 'The video engine, the cast helper and the\nMIDI synthesizer are listed in THIRD_PARTY_LICENSES.md, installed with the app.'
  : rust
  ? 'The video and VPN helpers are not\npart of the installer: Haul downloads them from their own publishers on first use.'
  : 'FFmpeg is included as a separate\nprogram under the LGPL, with its licences and source address in the resources\\ffmpeg folder. Every sound is CC0.';
writeFileSync(out, `Third-party notices for ${app} ${own.version}

${app} includes the components below. Each stays under its own licence. ${tauri ? '' : 'Electron and Chromium ship their notices\ninside the installed app (LICENSE.electron.txt and LICENSES.chromium.html).'} ${extra}
${all.map(block).join('')}`);
console.log(`${crates.length} crates, ${js.size} JavaScript packages, ${all.filter((p) => !p.texts.length).length} without a licence file`);
