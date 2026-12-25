# Maintaining the site

Every page comes from `site/products.mjs`. `npm run check` builds into `dist/` and checks links and buttons;
`npm run check -- --online` also checks that every download answers. A push to `main` publishes the site.

## A new version of an app

1. Build the installers in the app's own repo (Haul: its `installers` workflow runs on each version tag).
2. Haul notices: `node scripts/notices.mjs <path to Haul> THIRD_PARTY_NOTICES.txt` from a checkout of that tag.
3. `gh release create <app>-v<version>` here with the installers and notices attached.
4. Update the version and file names in `site/products.mjs`, then push.

A platform with no entry in `downloads` shows a switched-off "Coming soon" button.

## A new version of Story Maker

Commit the version and its `CHANGELOG.md` entry in the app's repo, then here:
`node scripts/publish-story.mjs <version> --dry-run`, and without `--dry-run` to publish. It builds the public edition
(CC0 sounds only), releases it, moves the download page and writes `site/story-maker/update/latest.yml`, which
installed public copies read. Your own copy is separate: `pnpm update:mine` in the app's repo.

## A new version of VLX

VLX is built here from a throwaway copy, with the engine of the `vlx-engine-1` release. Use a drive with 20 GB free.

1. `git diff --stat <commit in editions/vlx-engine.json> <new commit> -- THIRD_PARTY_LICENSES.md engine src-tauri/Cargo.lock cast-helper/requirements.txt cast-helper/manifest.json pnpm-lock.yaml`
   in the app's repo. If a component or its version changed, settle the notices or make a new engine release first
   (`vlx-engine.yml`, then `vlx-pack.yml`).
2. Put the new commit into `editions/vlx-engine.json`, then `node editions/vlx.mjs <path to VLX> <empty folder>`.
3. Download `vlx-engine-licences.zip` from the engine release, compare its hash with `SHA256SUMS.txt`, and copy it into the
   folder as `engine-licences.zip`, before any cargo command.
4. There: `pnpm install --frozen-lockfile`, `pnpm engine`, `pnpm cast:build`. Then all tests: `pnpm test`, `pnpm typecheck`,
   `pnpm test:cast`, `cargo test --manifest-path src-tauri/Cargo.toml`, `pnpm corpus`.
5. `pnpm tauri build --bundles nsis`. Unpack the installer with 7-Zip and look: the licence files are there, the engine's files
   have the hashes of the edition's engine, `cast\ffmpeg\decoders.json` exists, and `THIRD_PARTY_LICENSES.md` names the engine release.
6. Run it once with a test identity (`pnpm tauri build --no-bundle --config <file>`), so that an installed VLX is left alone.
7. Notices: `node scripts/notices.mjs <folder> THIRD_PARTY_NOTICES.txt`. Write `SHA256SUMS.txt` for the installer.
8. `gh release create vlx-v<version> --latest=false` with the three files. Only then update `site/products.mjs`, run
   `npm run check -- --online`, and push. If the old version has a security flaw, say so in the first line of its notes.

## Haul's marketplace feeds

`site/haul/feeds.json` is what Haul's marketplace lists. Each entry is an `id` (lower case, digits, hyphens), `name`, `category`,
`region`, `about` and the https `url` of an RSS or Atom feed. Push an edit and Haul shows it next time the marketplace is
opened. A listing only shows headlines: it cannot add downloads. Keep `engine/feeds.json` in the app as the offline copy.

## Public editions

A public installer may leave out content that cannot be shared (for example uncleared sounds). That is done by
packaging rules kept for the public build. The app's code and its own everyday build are not changed.
