// Builds the public edition of VLX from its last commit, tests it, releases it and tells installed copies of it.
//   node scripts/publish-vlx.mjs <path to VLX> <version> --soft|--hard --notes "One sentence for the user." [--dry-run]
// --soft: installed when VLX is next closed. --hard: for a fault that matters. VLX asks for a restart, again and again; from every version
//   before this one. There is no default.
// --dry-run: does it all but the release, the commit and the push, and leaves this repository as it was. What would be published lies in
//   `out` of the work folder. Do this first, and try the edition by hand as docs/maintaining.md says.
// --installer <file>, only with --dry-run: takes this file, and neither builds nor tests.
// --release-notes <file>: the text of the release, in place of the entry in VLX's CHANGELOG.md and the lines around it.
// --licences-checked: goes on although parts of VLX have changed since the last edition. docs/maintaining.md says what to settle before.
// --key <file>: the private key, in place of %USERPROFILE%\.vlx-signing\update.key. Only its path is used, and it is never shown.
// Needs `gh` signed in, pnpm, Rust on the PATH, Python 3.13, 7-Zip, and 20 GB on the drive of VLX.
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statfsSync, statSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { FEED, installerName, installerUrl, isNewer, isSigned, movePage, nextIndex } from './vlx-feed.mjs';

const { values: options, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    soft: { type: 'boolean' }, hard: { type: 'boolean' }, notes: { type: 'string' }, 'dry-run': { type: 'boolean' },
    installer: { type: 'string' }, 'licences-checked': { type: 'boolean' }, 'release-notes': { type: 'string' }, key: { type: 'string' },
  },
});
const [vlxPath, version] = positionals;
const stop = (why) => {
  console.error(why);
  process.exit(1);
};
if (positionals.length !== 2 || !options.notes) stop('usage: node scripts/publish-vlx.mjs <VLX> <version> --soft|--hard --notes "…" [--dry-run]');
if (!options.soft === !options.hard) stop('Say --soft or --hard. Hard is for a fault that matters: VLX then asks for a restart.');
const dry = !!options['dry-run'];
if (options['release-notes'] && !existsSync(options['release-notes'])) stop(`There is no file ${options['release-notes']}.`);
if (options.installer && !dry) stop('--installer is for --dry-run only: what is released is built and tested here.');

const REPO = 'tanmaysaxena/prjx-releases';
const site = path.resolve(import.meta.dirname, '..');
const vlx = path.resolve(vlxPath);
const tag = `vlx-v${version}`;
const work = path.join(path.parse(vlx).root, '.scratch', 'vlx-public');
const [app, out, unpacked] = ['app', 'out', 'unpacked'].map((name) => path.join(work, name));
const key = path.resolve(options.key ?? path.join(homedir(), '.vlx-signing', 'update.key'));
const ENGINE = path.join(site, 'editions', 'vlx-engine.json');
const PAGE = path.join(site, 'site', 'products.mjs');
const feedFile = path.join(site, FEED);

// Everything heavy stays off the system drive.
const env = { ...process.env, CARGO_TARGET_DIR: path.join(work, 'target'), VLX_SCRATCH: path.join(work, 'scratch') };
env.TEMP = env.TMP = path.join(work, 'scratch', 'tmp');
/** What a program prints. */
const ask = (cmd, args, cwd = site) => execFileSync(cmd, args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'], maxBuffer: 1 << 26, windowsHide: true }).trim();
const run = (cmd, args, cwd, more = {}) => {
  console.log(`> ${cmd} ${args.join(' ')}`);
  execFileSync(cmd, args, { cwd, env: { ...env, ...more }, stdio: ['ignore', 'inherit', 'inherit'], windowsHide: true });
};
/** pnpm and npm are scripts, which Windows starts through its shell. Only with fixed words. */
const script = (line, cwd, more) => (process.platform === 'win32' ? run('cmd', ['/d', '/c', ...line.split(' ')], cwd, more) : run(line.split(' ')[0], line.split(' ').slice(1), cwd, more));
/** Tests with time limits fail on a busy disk. Those that did are run again alone. Each has to pass `passes` times, and may
 * fail `faults` times more; otherwise this stops. `failed` finds their names in what was printed. */
const testAgain = (cmd, args, cwd, more, failed, alone, passes, faults) => {
  console.log(`> ${cmd} ${args.join(' ')}`);
  const { status, stdout } = spawnSync(cmd, args, { cwd, env: { ...env, ...more }, encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'], maxBuffer: 1 << 28, windowsHide: true });
  console.log(stdout);
  if (status === 0) return;
  const names = failed(stdout ?? '');
  if (!names.length || names.length > 40) stop(`${cmd} failed, and not only in some tests.`);
  console.warn(`FAILED AT FIRST, run again alone: ${names.join(', ')}`);
  for (const name of names) {
    for (let passed = 0, left = faults; passed < passes; ) {
      try {
        run(cmd, alone(name), cwd, more);
        passed++;
      } catch {
        if (left-- <= 0) stop(`${name} fails alone too.`);
      }
    }
  }
};
const hashOf = (file) => createHash('sha256').update(readFileSync(file)).digest('hex');
const json = (file) => JSON.parse(readFileSync(file, 'utf8'));

// 1. Is everything as it should be?
for (const [name, folder] of [['VLX', vlx], ['prjx-releases', site]]) {
  if (ask('git', ['status', '--porcelain'], folder)) stop(`${name} has changes that are not committed (${folder}).`);
}
// What is released can be found again by everybody, and the push publishes this version and nothing else. A dry run says so and goes on.
const demand = (isSo, why) => {
  if (isSo) return;
  if (!dry) stop(why);
  console.warn(`Not yet ready to publish: ${why}`);
};
for (const [name, folder, why] of [['VLX', vlx, 'Only what is on its main branch is released.'], ['prjx-releases', site, 'A push to main is what publishes.']]) {
  demand(ask('git', ['branch', '--show-current'], folder) === 'main', `${name} is not on main. ${why}`);
  ask('git', ['fetch', '-q', 'origin', 'main'], folder);
}
demand(ask('git', ['rev-parse', 'HEAD'], vlx) === ask('git', ['rev-parse', 'origin/main'], vlx), 'main of VLX is not the same as origin/main. Push or pull first.');
const waiting = ask('git', ['log', '--oneline', 'origin/main..HEAD']);
demand(!waiting, `prjx-releases has commits that are not pushed. They would be published along with VLX:\n${waiting}`);
if (!dry) ask('git', ['merge', '-q', '--ff-only', 'origin/main']);
const versions = {
  'package.json': json(path.join(vlx, 'package.json')).version,
  'src-tauri/tauri.conf.json': json(path.join(vlx, 'src-tauri', 'tauri.conf.json')).version,
  'src-tauri/Cargo.toml': /^version = "(.+)"/m.exec(readFileSync(path.join(vlx, 'src-tauri', 'Cargo.toml'), 'utf8'))?.[1],
};
for (const [file, found] of Object.entries(versions)) if (found !== version) stop(`${file} of VLX says ${found}, not ${version}.`);
const changes = readFileSync(path.join(vlx, 'CHANGELOG.md'), 'utf8').split(/^## /m).find((part) => part.split(/\s/)[0] === version);
if (!changes) stop(`CHANGELOG.md of VLX has no entry for ${version}.`);
// The page says how many commits made this version. A shallow clone would count too few.
if (ask('git', ['rev-parse', '--is-shallow-repository'], vlx) !== 'false') stop('VLX is a shallow clone, so its commits cannot be counted. Run git fetch --unshallow there.');
const moved = movePage(readFileSync(PAGE, 'utf8'), version, Number(ask('git', ['rev-list', '--count', 'HEAD'], vlx)));
if (!isNewer(version, moved.old)) stop(`${version} is not newer than ${moved.old}, which is on the page.`);
if (!existsSync(key)) stop(`The signing key is not at ${key}. Do not make a new one: installed copies accept only the old one.`);
const publicKey = readFileSync(path.join(vlx, 'src-tauri', 'update.pub'), 'utf8');
let last = null;
if (existsSync(feedFile)) {
  const old = json(feedFile);
  if (!isSigned(old.index, old.signature, publicKey)) stop('The signature of the present feed does not fit update.pub of VLX. Installed copies would refuse a feed with another key.');
  last = JSON.parse(old.index);
}
// Throws if the notes or the version do not fit, before hours of building.
nextIndex(last, { version, hard: options.hard, notes: options.notes });
if (!dry && spawnSync('gh', ['release', 'view', tag, '-R', REPO], { stdio: 'ignore', windowsHide: true }).status === 0) stop(`The release ${tag} is there already.`);
const { bavail, bsize } = statfsSync(path.parse(vlx).root);
if (!options.installer && bavail * bsize < 20e9) stop(`Less than 20 GB are free on ${path.parse(vlx).root}`);

// The helper that runs a site's script is built with cargo too, before the tests. Better to miss it now than after an hour.
if (!options.installer) for (const tool of ['cargo', 'rustc']) if (spawnSync(tool, ['--version'], { stdio: 'ignore', windowsHide: true }).status !== 0) stop(`${tool} does not run. Is Rust on the PATH?`);

// 2. Do the licences still fit?
const engine = json(ENGINE);
const commit = ask('git', ['rev-parse', '--short', 'HEAD'], vlx);
const parts = ['THIRD_PARTY_LICENSES.md', 'engine', 'src-tauri/Cargo.lock', 'cast-helper/requirements.txt', 'cast-helper/manifest.json',
  'cast-helper/js/Cargo.lock', 'cast-helper/licences', 'licences', 'pnpm-lock.yaml'];
const differ = ask('git', ['diff', '--stat', engine.commit, commit, '--', ...parts], vlx);
if (differ && !options['licences-checked']) {
  // The version of VLX itself is in Cargo.lock too.
  const isVersionOnly = ask('git', ['diff', '--numstat', engine.commit, commit, '--', ...parts], vlx) === '1\t1\tsrc-tauri/Cargo.lock';
  if (!isVersionOnly) stop(`Parts of VLX have changed since the last edition (${engine.commit}):\n${differ}\nSettle their notices, or make a new engine release first (docs/maintaining.md). Then add --licences-checked.`);
}

// 3. to 5. The edition: made, tested, built, looked into.
rmSync(work, { recursive: true, force: true });
for (const folder of [env.TEMP, out]) mkdirSync(folder, { recursive: true });
const installer = path.join(out, installerName(version));
if (options.installer) {
  copyFileSync(options.installer, installer);
} else {
  run('node', [path.join(site, 'editions', 'vlx.mjs'), vlx, app, commit], site);
  const licences = path.join(work, 'licences');
  run('gh', ['release', 'download', engine.tag, '-R', REPO, '-p', 'vlx-engine-licences.zip', '-p', 'SHA256SUMS.txt', '-D', licences], site);
  const zip = path.join(licences, 'vlx-engine-licences.zip');
  if (!readFileSync(path.join(licences, 'SHA256SUMS.txt'), 'utf8').toLowerCase().includes(hashOf(zip))) stop('vlx-engine-licences.zip does not have the hash in SHA256SUMS.txt.');
  // Before any cargo command: the bundle lists it.
  copyFileSync(zip, path.join(app, 'engine-licences.zip'));
  for (const line of ['pnpm install --frozen-lockfile', 'pnpm engine', 'pnpm cast:build', 'pnpm test', 'pnpm typecheck', 'pnpm test:cast']) script(line, app);
  const cargo = ['test', '--manifest-path', 'src-tauri/Cargo.toml'];
  testAgain('cargo', [...cargo, '--no-fail-fast'], app, {}, (text) => [...text.matchAll(/^test (\S+) \.\.\. FAILED/gm)].map((found) => found[1]),
    (name) => [...cargo, '--', '--exact', name], 3, 0);
  // The samples are large, and stay where VLX keeps them.
  testAgain('node', ['scripts/corpus.mjs'], app, { VLX_SCRATCH: path.join(path.parse(vlx).root, '.scratch', 'prj-vlx') },
    (text) => /rows as expected; wrong: (.+)/.exec(text)?.[1].trim().split(', ') ?? [], (name) => ['scripts/corpus.mjs', name], 1, 3);
  script('pnpm tauri build --bundles nsis', app);
  copyFileSync(path.join(env.CARGO_TARGET_DIR, 'release', 'bundle', 'nsis', installerName(version)), installer);
  lookInside();
}

function lookInside() {
  const zip = process.env.SEVEN_ZIP ?? 'C:\\Program Files\\7-Zip\\7z.exe';
  execFileSync(zip, ['x', '-y', `-o${unpacked}`, installer], { stdio: ['ignore', 'ignore', 'inherit'], windowsHide: true });
  const at = (name) => path.join(unpacked, name);
  const texts = [...['THIRD_PARTY_NOTICES.txt', 'LGPL-2.1.txt', 'LGPL-3.0.txt', 'GPL-3.0.txt', 'fonts/OFL-jura.txt'].map((name) => `licences/${name}`),
    ...['CPython.txt', 'FFmpeg.txt', 'vlx-js.txt'].map((name) => `cast/licences/${name}`)];
  for (const name of ['vlx.exe', 'cast/licences', 'lib/midi', ...texts]) if (!existsSync(at(name))) stop(`The installer lacks ${name}.`);
  // Every package of the cast helper has its text, yt-dlp among them. mutagen, which yt-dlp can use, is GPL.
  const kept = readdirSync(at('cast/licences')).map((name) => name.toLowerCase());
  const packages = readdirSync(at('cast/lib')).map((name) => /^(.+)-([^-]+)\.dist-info$/.exec(name)).filter(Boolean);
  for (const [, name, its] of packages) {
    if (/^mutagen$/i.test(name)) stop('The installer has mutagen, which is GPL.');
    const plain = (text) => text.toLowerCase().replaceAll(/[-_.]+/g, '-');
    if (!kept.some((file) => plain(file) === plain(`${name}-${its}.txt`))) stop(`The installer has no licence text of ${name} ${its}.`);
  }
  if (!packages.some(([, name]) => name === 'yt_dlp')) stop('The installer lacks yt-dlp.');
  // The last two: what the engine needs on a Windows without them.
  for (const name of ['lib/libmpv-2.dll', 'cast/ffmpeg/ffmpeg.exe', 'cast/ffmpeg/decoders.json', 'cast/vlx-cast.exe', 'cast/vlx-js.exe', 'cast/lib/yt_dlp.zip',
    'engine-licences.zip', 'licences/THIRD_PARTY_NOTICES.txt', 'cast/vcruntime140.dll', 'lib/fallback/vulkan-1.dll']) {
    if (!existsSync(at(name))) stop(`The installer lacks ${name}.`);
    const own = name.includes('/') ? path.join('src-tauri', name) : name;
    if (hashOf(at(name)) !== hashOf(path.join(app, own))) stop(`${name} in the installer is not the one of this edition.`);
  }
  const licences = readFileSync(at('THIRD_PARTY_LICENSES.md'), 'utf8');
  if (!licences.includes(`releases/tag/${engine.tag}`) || licences.includes('Before any public release')) stop('THIRD_PARTY_LICENSES.md in the installer is not the one of this edition.');
  if (/openh264/i.test(ask(at('cast/ffmpeg/ffmpeg.exe'), ['-hide_banner', '-buildconf']).replaceAll('--disable-libopenh264', ''))) stop('FFmpeg in the installer has OpenH264.');
}

// 7. What goes beside it.
const { size } = statSync(installer);
const sha256 = hashOf(installer);
// The two texts that VLX's installer has: what is in it, and the licences of all that is compiled in.
if (!options.installer) {
  const both = [path.join(app, 'THIRD_PARTY_LICENSES.md'), path.join(app, 'src-tauri', 'licences', 'THIRD_PARTY_NOTICES.txt')].map((file) => readFileSync(file, 'utf8').trim());
  writeFileSync(path.join(out, 'THIRD_PARTY_NOTICES.txt'), `Third-party notices for VLX ${version}, as they are installed with it. Paths are those in VLX's folder.\n\n${both.join(`\n\n${'='.repeat(100)}\n\n`)}\n`);
}
writeFileSync(path.join(out, 'SHA256SUMS.txt'), `${sha256}  ${installerName(version)}\n`);
const notes = path.join(work, 'notes.md');
writeFileSync(notes, options['release-notes'] ? readFileSync(options['release-notes'], 'utf8') : `VLX ${version}, for Windows 10/11 (64-bit). VLX is a working name.

${options.hard ? `**${options.notes.trim()} Please update.**\n\n` : ''}${changes.slice(changes.indexOf('\n') + 1).trim()}

**Engine:** our own LGPL build of libmpv and FFmpeg. Licences and source: the [${engine.tag}](https://github.com/${REPO}/releases/tag/${engine.tag}) release.

The installer is not signed and has not been run on a clean computer. Casting is little tried on real TVs.
`);

// The feed: signed with the private key, and checked with the public one that this VLX and the installed ones have.
const index = JSON.stringify(nextIndex(last, { version, hard: options.hard, sha256, size, notes: options.notes, published: new Date().toISOString() }));
const unsigned = path.join(work, 'index.json');
writeFileSync(unsigned, index);
const tauri = [app, vlx].map((folder) => path.join(folder, 'node_modules', '@tauri-apps', 'cli', 'tauri.js')).find(existsSync);
if (!tauri) stop('The Tauri CLI is not there. Run pnpm install in VLX.');
const signer = spawnSync(process.execPath, [tauri, 'signer', 'sign', '-f', key, '-p', '', unsigned], { stdio: 'ignore', windowsHide: true });
if (signer.status !== 0) stop('The feed could not be signed.');
const signature = readFileSync(`${unsigned}.sig`, 'utf8').trim();
if (!isSigned(index, signature, publicKey)) stop(`The key at ${key} does not belong to update.pub of VLX. Installed copies would refuse the feed.`);
const feed = `${JSON.stringify({ index, signature })}\n`;

/** The feed and the page that names the same version. Returns what puts them back. */
function writeSite() {
  const before = [PAGE, ENGINE, feedFile].map((file) => [file, existsSync(file) ? readFileSync(file) : null]);
  mkdirSync(path.dirname(feedFile), { recursive: true });
  writeFileSync(feedFile, feed);
  writeFileSync(PAGE, moved.text);
  writeFileSync(ENGINE, readFileSync(ENGINE, 'utf8').replace(`"commit": "${engine.commit}"`, `"commit": "${commit}"`));
  return () => {
    for (const [file, bytes] of before) bytes ? writeFileSync(file, bytes) : rmSync(file, { force: true });
    if (!last) rmSync(path.join(site, 'site', 'vlx'), { recursive: true, force: true });
  };
}

if (dry) {
  writeFileSync(path.join(out, 'latest.json'), feed);
  const undo = writeSite();
  try {
    script('npm run check', site);
  } finally {
    undo();
  }
  console.log(`\nWould release ${tag} (${options.hard ? 'hard' : 'soft'}):\n${readdirSync(out).map((name) => `  ${name}`).join('\n')}\n${JSON.stringify(JSON.parse(index), null, 2)}\nNothing was published. It lies in ${out}; ${work} can be deleted.`);
  process.exit(0);
}

// 8. The release first, then what points at it.
run('gh', ['release', 'create', tag, '-R', REPO, '--latest=false', '--title', `VLX ${version}`, '--notes-file', notes, ...readdirSync(out).map((name) => path.join(out, name))], site);
const online = async () => {
  const answer = await fetch(installerUrl(version));
  if (!answer.ok) return false;
  return createHash('sha256').update(Buffer.from(await answer.arrayBuffer())).digest('hex') === sha256;
};
let isThere = false;
for (let tries = 0; tries < 5 && !isThere; tries++) {
  if (tries) await new Promise((done) => setTimeout(done, 10_000));
  isThere = await online().catch(() => false);
}
if (!isThere) stop(`The release ${tag} is made, but its installer cannot be downloaded as it was built. Installed copies were told nothing. Look at the release and delete it, then run this again.`);
const undo = writeSite();
try {
  script('npm run check -- --online', site);
} catch (error) {
  undo();
  console.error(`The release ${tag} is made, but the site does not pass its check. Installed copies were told nothing. Delete the release and run this again.`);
  throw error;
}
ask('git', ['add', 'site/products.mjs', 'editions/vlx-engine.json', FEED]);
ask('git', ['commit', '-q', '-m', `VLX ${version}`]);
try {
  ask('git', ['push', '-q', 'origin', 'HEAD']);
} catch {
  stop(`The release ${tag} is made and the commit "VLX ${version}" is here, but it could not be pushed. Installed copies were told nothing.
Do not run this again. Finish it by hand in ${site}:
  git pull --rebase origin main
  npm run check -- --online
  git push origin HEAD
Or take it back: git reset --hard HEAD~1, and gh release delete ${tag} --cleanup-tag -R ${REPO}`);
}
rmSync(work, { recursive: true, force: true });
console.log(`Published VLX ${version}. Installed copies find it within six hours, or at their next start.`);
