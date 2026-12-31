// Builds the public edition of Story Maker and puts it on the download site, where installed public copies find it.
//   node scripts/publish-story.mjs <version> [--dry-run]
// The app's repository is only read, and only what is committed there goes in. Needs `gh` signed in and pnpm.
// --dry-run builds everything and publishes nothing; the site is not touched.
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { moveCommits } from './commits.mjs';
import { isAdult } from '../editions/adult.mjs';
import { localSigns, publicNotes } from './public-only.mjs';

const version = process.argv[2];
const dry = process.argv.includes('--dry-run');
if (!/^\d+\.\d+\.\d+$/.test(version ?? '')) throw new Error('usage: node scripts/publish-story.mjs <version> [--dry-run]');

const site = path.resolve(import.meta.dirname, '..');
const app = path.resolve(process.env.STORY_APP ?? path.join(site, '..', 'audio-story-maker'));
const scratch = path.join(path.parse(site).root, '.scratch', 'story-publish');
const edition = path.join(scratch, 'edition');
const repo = 'tanmaysaxena/prjx-releases';
const tag = `story-maker-v${version}`;
const run = (cmd, args, cwd = site) => execFileSync(cmd, args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'], maxBuffer: 1 << 26 }).trim();
// pnpm and npm are command files on Windows, which only the shell can start.
const shell = (command, cwd) => execFileSync(command, { cwd, stdio: 'inherit', shell: true });

const committed = (file) => run('git', ['show', `HEAD:${file}`], app);
if (JSON.parse(committed('package.json')).version !== version) throw new Error(`The committed Story Maker is not ${version}.`);
const changes = committed('CHANGELOG.md').split(/^## /m).find((s) => s.startsWith(`${version} `));
if (!changes) throw new Error(`CHANGELOG.md has no entry for ${version}.`);
if (!dry) {
  if (run('git', ['status', '--porcelain'])) throw new Error(`${site} has changes of its own. Commit or set them aside first.`);
  run('git', ['pull', '-q', '--ff-only', 'origin', 'main']);
}

// The app's checks run here, not on GitHub Actions: nothing is built for the public unless they pass.
shell('pnpm check', app);

rmSync(scratch, { recursive: true, force: true });
mkdirSync(scratch, { recursive: true });
shell(`node editions/story-maker.mjs "${app}" "${edition}"`, site);
shell('pnpm install --no-frozen-lockfile', edition);
shell('node scripts/desktop.mjs --installer', edition);

const installer = `Story-Maker-${version}-win.exe`;
const built = [installer, `${installer}.blockmap`].map((file) => path.join(edition, 'release', file));
// electron-builder names files beside the list; ours are attached to a release, so the list gets their full addresses.
const list = readFileSync(path.join(edition, 'release', 'latest.yml'), 'utf8')
  .replace(/^(\s*(?:- )?(?:url|path): )(?!https?:)(\S+)/gm, (_, key, file) => `${key}https://github.com/${repo}/releases/download/${tag}/${file}`);
const notices = path.join(scratch, 'story-THIRD_PARTY_NOTICES.txt');
shell(`node scripts/notices.mjs "${edition}" "${notices}"`, site);
const notes = path.join(scratch, 'notes.md');
const said = publicNotes(changes);
if (!/^- /m.test(said)) throw new Error(`CHANGELOG.md says nothing about ${version} for the public.`);
writeFileSync(notes, `Story Maker ${said.replace(/^.*\n/, `${version}\n`)}\nThe installer is not signed. It is for Windows.\n`);
const attach = [...built, notices];

// Only the public edition leaves this computer.
const app_ = path.join(edition, 'release', 'win-unpacked');
const feeds = readFileSync(path.join(app_, 'resources', 'app-update.yml'), 'utf8');
if (!existsSync(path.join(app_, 'Story Maker.exe'))) throw new Error('This build is not the app "Story Maker".');
if (!feeds.includes('https://tanmaysaxena.github.io/prjx-releases/story-maker/update')) throw new Error('This build does not update from the public site.');
const signs = localSigns({
  ...Object.fromEntries([...attach.map((f) => path.basename(f)), ...readdirSync(app_), ...readdirSync(path.join(edition, 'release'))].map((name) => [name, ''])),
  'the update list': list, 'app-update.yml': feeds, 'the release notes': readFileSync(notes, 'utf8'),
});
if (signs.length) throw new Error(`Not published:\n${signs.join('\n')}`);
// Checked again on the built app itself: what is in it is what people get.
const library = path.join(app_, 'resources', 'library');
const adult = readdirSync(library, { recursive: true }).map((f) => `library/${f.replaceAll('\\', '/')}`).filter((f) => f !== 'library/taxonomy.json' && isAdult(f, f.endsWith('.json') ? JSON.parse(readFileSync(path.join(app_, 'resources', f), 'utf8')) : {}));
if (adult.length) throw new Error(`Not published: ${adult.length} adult sounds are in the build, such as ${adult.slice(0, 3).join(', ')}`);

const page = path.join(site, 'site', 'products.mjs');
const before = readFileSync(page, 'utf8');
const old = /const STORY = 'story-maker-v([\d.]+)';/.exec(before)?.[1];
const at = before.indexOf("slug: 'story-maker'");
if (!old || at < 0) throw new Error('products.mjs has no Story Maker entry to move.');
const moved = before.slice(0, at).replace(`const STORY = 'story-maker-v${old}';`, `const STORY = '${tag}';`)
  + before.slice(at).replace(`version: '${old}',`, `version: '${version}',`).replace(`Story-Maker-${old}-`, `Story-Maker-${version}-`);
const after = moveCommits(moved, 'story-maker', version, Number(run('git', ['rev-list', '--count', 'HEAD'], app)));

if (dry) {
  copyFileSync(notices, path.join(scratch, path.basename(notices)));
  writeFileSync(path.join(scratch, 'latest.yml'), list);
  console.log(`\nWould release ${tag} with:\n${attach.map((f) => `  ${path.basename(f)}`).join('\n')}\nUpdate list:\n${list}`);
  console.log(`Page: ${old} -> ${version} (${after === before ? 'unchanged' : 'would change'}). Nothing was published.`);
} else {
  run('gh', ['release', 'create', tag, ...attach, '-R', repo, '--latest=false', '--title', `Story Maker ${version}`, '--notes-file', notes]);
  mkdirSync(path.join(site, 'site', 'story-maker', 'update'), { recursive: true });
  writeFileSync(path.join(site, 'site', 'story-maker', 'update', 'latest.yml'), list);
  writeFileSync(page, after);
  shell('npm run check', site);
  // The release is there before the list that points at it is.
  run('git', ['add', 'site/products.mjs', 'site/story-maker/update']);
  run('git', ['commit', '-q', '-m', `Story Maker ${version}`]);
  run('git', ['push', '-q', 'origin', 'HEAD:main']);
  rmSync(scratch, { recursive: true, force: true });
  console.log(`Published Story Maker ${version}. Installed public copies will find it within six hours, or at their next start.`);
}
