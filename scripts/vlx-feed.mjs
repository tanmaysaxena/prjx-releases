// The signed file that installed copies of VLX read: { index, signature }. `index` is JSON as one string, and the signature is for exactly
// its bytes. VLX's `src-tauri/src/updates/feed.rs` reads it.
import { createHash, createPublicKey, verify } from 'node:crypto';

export const FEED = 'site/vlx/update/latest.json';
const RELEASES = 'https://github.com/tanmaysaxena/prjx-releases/releases/download';
const VERSION = /^(\d+)\.(\d+)\.(\d+)$/;

export const installerName = (version) => `VLX_${version}_x64-setup.exe`;
export const installerUrl = (version) => `${RELEASES}/vlx-v${version}/${installerName(version)}`;

/** Whether `a` is a newer version than `b`. */
export function isNewer(a, b) {
  const [left, right] = [a, b].map((text) => {
    const parts = VERSION.exec(text);
    if (!parts) throw new Error(`"${text}" is no version like 0.3.0`);
    return parts.slice(1).map(Number);
  });
  const at = left.findIndex((part, i) => part !== right[i]);
  return at >= 0 && left[at] > right[at];
}

/** The next index. `last`: the one before it, or null. */
export function nextIndex(last, { version, hard, sha256, size, notes, published }) {
  if (last && !isNewer(version, last.version)) throw new Error(`${version} is not newer than ${last.version}, which the feed names`);
  if (!notes?.trim() || notes.length > 500 || /[\r\n]/.test(notes)) throw new Error('--notes: one or two sentences on one line, at most 500 characters. VLX shows them.');
  return {
    serial: (last?.serial ?? 0) + 1,
    published,
    version,
    // Every version before this one asks for a restart. A soft update keeps the last hard one.
    hardBelow: hard ? version : (last?.hardBelow ?? null),
    url: installerUrl(version),
    sha256,
    size,
    notes: notes.trim(),
  };
}

const lines = (base64) => Buffer.from(base64, 'base64').toString('utf8').split('\n');

/** Checks a signature of `tauri signer sign` as VLX does. `publicKey`: the text of `update.pub`. */
export function isSigned(text, signature, publicKey) {
  try {
    const key = Buffer.from(lines(publicKey)[1], 'base64');
    const [, own, comment, all] = lines(signature);
    const signed = Buffer.from(own, 'base64');
    if (key.length !== 42 || signed.length !== 74 || signed.toString('latin1', 0, 2) !== 'ED' || !signed.subarray(2, 10).equals(key.subarray(2, 10))) return false;
    // The bytes before an Ed25519 key in the form that Node reads.
    const spki = Buffer.concat([Buffer.from('302a300506032b6570032100', 'hex'), key.subarray(10)]);
    const ed25519 = createPublicKey({ key: spki, format: 'der', type: 'spki' });
    const hash = createHash('blake2b512').update(text).digest();
    const trusted = Buffer.from(comment.replace(/^trusted comment: /, ''));
    return verify(null, hash, ed25519, signed.subarray(10)) && verify(null, Buffer.concat([signed.subarray(10), trusted]), ed25519, Buffer.from(all, 'base64'));
  } catch {
    return false;
  }
}

/** The page with VLX moved to `version`, which `commits` commits made. Nothing else on it changes. */
export function movePage(text, version, commits) {
  if (!Number.isInteger(commits) || commits < 1) throw new Error(`"${commits}" is no number of commits`);
  const start = text.indexOf("slug: 'vlx'");
  const old = /version: '([\d.]+)'/.exec(text.slice(start))?.[1];
  if (start < 0 || !old) throw new Error('products.mjs has no VLX to move');
  const change = (from, to) => {
    if (!text.includes(from)) throw new Error(`products.mjs: expected ${from}`);
    text = text.replace(from, to);
  };
  const vlx = text.slice(start).replace(`version: '${old}'`, `version: '${version}'`);
  const line = /commits: \{ at: '[\d.]+', count: \d+ \}/;
  // Its own line, not that of the product after it.
  if (!line.test(vlx.split("slug: '")[1])) throw new Error('products.mjs has no commits of VLX to move');
  text = text.slice(0, start) + vlx.replace(line, `commits: { at: '${version}', count: ${commits} }`);
  change(`const VLX = 'vlx-v${old}';`, `const VLX = 'vlx-v${version}';`);
  change(installerName(old), installerName(version));
  return { text, old };
}
