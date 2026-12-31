// What counts as an adult sound. The public edition ships none: a free-to-share licence says nothing about what a sound is.
// Publishing any would first need a control in the app that a person switches on themselves.

/** Library folders that are adult as a whole. */
export const ADULT_FOLDERS = ['sexy-moans-female', 'sexy-moans-male', 'intimate', 'intimate-breathing', 'kissing', 'licking',
  'thrusts', 'body-slapping', 'bed-sounds', 'bdsm', 'sensual', 'red-hot'];
// Elsewhere, what a record calls itself. "adult" alone is not here: the library also marks drinks with it.
const WORDS = /\b(moan\w*|orgasm\w*|erotic\w*|sensual|sexy|sex|nsfw|porn\w*|lewd|bdsm|fetish)\b/i;

/** Whether the sound at `file` (library/<type>/<folder>/name), described by `record`, is adult. */
export function isAdult(file, record = {}) {
  if (file.split('/').some((part) => ADULT_FOLDERS.includes(part))) return true;
  return WORDS.test([file.split('/').pop(), record.title, record.originalName, record.category, ...[record.tags, record.mood].flat()].join(' ').replace(/_/g, ' '));
}

/** The library's list of kinds, without the adult ones. */
export function cleanTaxonomy(taxonomy) {
  const clean = (value) => Array.isArray(value) ? value.filter((v) => !ADULT_FOLDERS.includes(v) && !WORDS.test(v) && v !== 'adult')
    : value && typeof value === 'object' ? Object.fromEntries(Object.entries(value).map(([k, v]) => [k, clean(v)])) : value;
  return clean(taxonomy);
}
