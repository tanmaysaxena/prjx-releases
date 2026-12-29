// The owner's own copies are <Product>-local. Nothing of theirs is ever published: not a file, not an address, not a note.
const LOCAL = /[A-Za-z][ -]local\b/i;

/** What is about a local copy, among files given as { name: text inside it, or '' }. */
export const localSigns = (files) => Object.entries(files).flatMap(([name, text]) =>
  LOCAL.test(name) || LOCAL.test(text) ? [`${name} belongs to, or names, a -local copy`] : []);

/** A changelog section without its "Your own copy:" lines, which are not for the public. */
export const publicNotes = (section) => section.split('\n').filter((line) => !/^- Your own copy:/.test(line)).join('\n');
