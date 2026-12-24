# Maintaining the site

Every page comes from `site/products.mjs`. `npm run check` builds into `dist/` and checks links and buttons;
`npm run check -- --online` also checks that every download answers. A push to `main` publishes the site.

## A new version of an app

1. Build the installers in the app's own repo (Haul: its `installers` workflow runs on each version tag).
2. Haul notices: `node scripts/notices.mjs <path to Haul> THIRD_PARTY_NOTICES.txt` from a checkout of that tag.
3. `gh release create <app>-v<version>` here with the installers and notices attached.
4. Update the version and file names in `site/products.mjs`, then push.

A platform with no entry in `downloads` shows a switched-off "Coming soon" button.

## Haul's marketplace feeds

`site/haul/feeds.json` is what Haul's marketplace lists. Each entry is an `id` (lower case, digits, hyphens), `name`, `category`,
`region`, `about` and the https `url` of an RSS or Atom feed. Push an edit and Haul shows it next time the marketplace is
opened. A listing only shows headlines: it cannot add downloads. Keep `engine/feeds.json` in the app as the offline copy.

## Public editions

A public installer may leave out content that cannot be shared (for example uncleared sounds). That is done by
packaging rules kept for the public build. The app's code and its own everyday build are not changed.
