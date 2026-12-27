# Maintaining the site

Every page comes from `site/products.mjs`. `npm run check` builds into `dist/` and checks links and buttons;
`npm run check -- --online` also checks that every download answers. A push to `main` publishes the site.

## A new version of an app

1. Build the installers in the app's own repo (Haul: its `installers` workflow runs on each version tag).
2. Haul notices: `node scripts/notices.mjs <path to Haul> THIRD_PARTY_NOTICES.txt` from a checkout of that tag.
3. `gh release create <app>-v<version>` here with the installers and notices attached.
4. Update the version and file names in `site/products.mjs`, then push.

A platform with no entry in `downloads` shows a switched-off "Coming soon" button.

## A new version of VLX

`node scripts/publish-vlx.mjs <path to VLX> <version> --soft|--hard --notes "One sentence for the user." [--dry-run]` builds VLX from a
throwaway copy of its last commit, with the engine of the `vlx-engine-1` release, tests it, releases it, and tells installed copies.

- **`--soft`**: downloaded quietly, installed when VLX is next closed. **`--hard`**: for a fault that matters. VLX asks for a restart, again
  and again, but never during a film. It holds for every older version, also if softer ones follow. One of the two has to be said.
- `--notes` is what VLX shows. The release gets the entry of VLX's `CHANGELOG.md`, or the text of `--release-notes <file>`.
- **The key** is at `%USERPROFILE%\.vlx-signing\update.key` on the owner's PC, and nowhere here. Never replace it: installed copies
  accept only that one. Keep a backup offline.

1. In VLX: the version in `package.json`, `src-tauri/tauri.conf.json`, `src-tauri/Cargo.toml` and `Cargo.lock`, and its entry in
   `CHANGELOG.md`; committed and pushed to `main`. This repository has to be on `main` with nothing unpushed. 20 GB have to be free on VLX's drive.
2. The script stops if a component changed since the last edition. Settle its notices, or make a new engine release first
   (`vlx-engine.yml`, then `vlx-pack.yml`; its tag and hashes go into `editions/vlx-engine.json`). Then add `--licences-checked`.
   `THIRD_PARTY_NOTICES.txt` of the release is made of the two texts that VLX installs. Microsoft's C runtime comes with CPython's Windows build and
   under its terms (`cast/licences/CPython.txt`): never change the file, nor take another copy without looking at Microsoft's terms.
3. Run it with `--dry-run`. Nothing is published, and this repository stays as it was. The result is in `<drive>:\.scratch\vlx-public`.
4. Try the edition there once with a test identity (`pnpm tauri build --no-bundle --config <file>` in `app`), so that an installed VLX is left alone.
5. Run it without `--dry-run`, on `main`. It builds anew, makes the release, downloads the installer again to compare it, and only then
   pushes the page and the feed (`site/vlx/update/latest.json`) in one commit. Rust tests and corpus rows that fail, as they do on
   a busy disk, are run again alone, and it stops if one still fails: look for `FAILED AT FIRST` in what it prints. If it stops after the release, also at the push, it says what to do.
6. If the old version has a security flaw, say so in the first line of its release notes.

`npm run check` fails if the feed and the page name different versions. Never edit the feed by hand: its signature would not fit.
To withdraw a version, publish a newer one.

## Haul's marketplace feeds

`site/haul/feeds.json` is what Haul's marketplace lists. Each entry is an `id` (lower case, digits, hyphens), `name`, `category`,
`region`, `about` and the https `url` of an RSS or Atom feed. Push an edit and Haul shows it next time the marketplace is
opened. A listing only shows headlines: it cannot add downloads. Keep `engine/feeds.json` in the app as the offline copy.

## Public editions

A public installer may leave out content that cannot be shared (for example uncleared sounds). That is done by
packaging rules kept for the public build. The app's code and its own everyday build are not changed.
