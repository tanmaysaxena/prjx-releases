# Maintaining the site

Every page comes from `site/products.mjs`. `npm run check` builds into `dist/` and checks links and buttons;
`npm run check -- --online` also checks that every download answers. A push to `main` publishes the site.

## Web apps and scripture data

Entries of `kind: 'web'` and `kind: 'data'` in `site/products.mjs` have a `link` and no version, downloads or changelog,
and their pages have no feedback form (the feedback sheet does not know them). `card` is the one-liner on the card.
Omni's says how many books a visitor can open: the entries of its `JSONs/*_ui_structure.json` not marked
`available: false` (82 on 2027-01-02). Count again when books are added. Screenshots are of signed-out screens only.

## Changelogs

Each card and product page has a **Changelog** button. It opens Camo's bottom sheet (scrim, floating Close pill, glass
card, one open version at a time; the page behind does not scroll), which holds the notes of the newest 40 GitHub releases of that
product, as GitHub renders them: an app's from here (tagged `<app>-v<version>`), a tool's from its own repo (`v<version>`).
`site/changelog.mjs` reads them while the site is built, so **the release notes are public text**: write them for a
visitor. Edited notes, or a new tool release, show at the next build (a push, or the daily one). A product whose releases
cannot be read has no button until the next build.

## A release is not done until the public copy has it

`npm run behind` compares each app's newest `v` tag with what its page offers and what its live update list names, and fails
if either is behind or there is no list. Run it at the end of every release. Story Maker sat at 0.10.0 here, without
updating, while 0.13.1 was out: nothing was looking.

## A new version of an app

1. Build the installers in the app's own repo (Haul: its `installers` workflow runs on each version tag).
2. Haul notices: `node scripts/notices.mjs <path to Haul> THIRD_PARTY_NOTICES.txt` from a checkout of that tag.
3. `gh release create <app>-v<version>` here with the installers and notices attached.
4. Update the version and file names in `site/products.mjs`, and `commits` below the version: `at` is the version, `count` is what
   `git rev-list --count <tag>` prints in the app's own repo (a full clone). Then push. A count whose `at` is not the version is not shown,
   and `npm test` fails.

The developer tools have the same line. Camo's tags hold one commit without history: count at the commit that the tag's message names.

A platform with no entry in `downloads` shows a switched-off "Coming soon" button.

## Product Hunt

Launch kits are in `launch/<product>/`; the site build leaves them out. `node scripts/launch-check.mjs launch/<product>` checks
Product Hunt's limits, and `npm test` runs it for every kit. Haul's pictures: `node scripts/launch-images.mjs <path to Haul>`.
After a release people would notice, write the forum post with the `product-hunt` skill (`update <product> <version>`).

## Dates, downloads and iterations

`site/stats.mjs` makes the small line on each card and product page. While the site is built it asks GitHub when the version on the page was
released and how often its installers were downloaded, all platforms together. Older versions, checksums, notices and blockmaps do not count,
and nothing is shown up to 10. The iterations are `commits` in `site/products.mjs`: only the number is public. Without GitHub's answer the
site is built all the same, without what is missing.

`pages.yml` builds once a day to keep the counts fresh. GitHub switches such a schedule off after 60 days without activity in the
repository; the Actions page has a button to switch it on again.

## A new version of Story Maker

Commit the version and its `CHANGELOG.md` entry in the app's repo, then here:
`node scripts/publish-story.mjs <version> --dry-run`, and without `--dry-run` to publish. It builds the public edition
(CC0 sounds only), releases it, moves the download page and writes `site/story-maker/update/latest.yml`, which
installed public copies read. Your own copy is separate: `pnpm update:mine` in the app's repo.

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
   pushes the page, with VLX's number of commits, and the feed (`site/vlx/update/latest.json`) in one commit. Rust tests and corpus rows that fail, as they do on
   a busy disk, are run again alone, and it stops if one still fails: look for `FAILED AT FIRST` in what it prints. If it stops after the release, also at the push, it says what to do.
6. If the old version has a security flaw, say so in the first line of its release notes.

`npm run check` fails if the feed and the page name different versions. Never edit the feed by hand: its signature would not fit.
To withdraw a version, publish a newer one.

## Adult sounds

The public edition of Story Maker ships none (`editions/adult.mjs`), and publishing stops if the built app holds one.
Should the owner decide to publish them, the app first needs an adult-content control that is off until a person turns it on.

## Haul's marketplace feeds

`site/haul/feeds.json` is what Haul's marketplace lists. Each entry is an `id` (lower case, digits, hyphens), `name`, `category`,
`region`, `about` and the https `url` of an RSS or Atom feed. Push an edit and Haul shows it next time the marketplace is
opened. A listing only shows headlines: it cannot add downloads. Keep `engine/feeds.json` in the app as the offline copy.

## Story Maker's sound packs

`site/marketplace.mjs` makes `story-maker/marketplace/` from `site/story-maker/marketplace/`: the `catalogue.json`, `covers/`, `banners/`
and `previews/` that `pnpm pack:build` writes in Story Maker's repository. Replace all four together, without the zips; those are attached
to releases here. `pnpm pack:publish` there does all of it. Story Maker reads the same catalogue. Without it the site is built without the page and the link to it.

A catalogue built with `--local` is for trying the page only: its zip links lead nowhere once published. `npm run check` says so here, and
fails on it in CI and with `-- --online`.

## Public editions

A public installer may leave out content that cannot be shared (for example uncleared sounds). That is done by
packaging rules kept for the public build. The app's code and its own everyday build are not changed.
