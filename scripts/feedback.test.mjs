import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';

const script = vm.createContext({});
vm.runInContext(readFileSync(new URL('../feedback/Code.gs', import.meta.url), 'utf8'), script);
const good = { product: 'haul', version: '0.36.0', build: 'public', type: 'broke', message: 'It stopped.', email: 'a@b.co', installId: 'x', system: { os: 'Windows' } };
const read = (change) => script.read(JSON.stringify({ ...good, ...change }), 'now', 'id1');

test('takes an email only in the right shape', () => {
  for (const ok of ['a@b.co', 'first.last+tag@mail.example.org']) assert.equal(script.validEmail(ok), true, ok);
  for (const bad of ['', 'a@b', 'a b@c.co', 'a@@b.co', 'a..b@c.co', '.a@c.co', 'a.@c.co', 'a@c..co', 'a@c.c', 'a@.co']) assert.equal(script.validEmail(bad), false, bad);
});

test('a row has every column, and starts as New', () => {
  const { row } = read({});
  assert.equal(row.length, script.HEADERS.length);
  assert.equal(row[script.HEADERS.indexOf('Type')], 'Something broke');
  assert.equal(row[script.HEADERS.indexOf('Status')], 'New');
});

test('refuses what it should', () => {
  for (const change of [{ product: 'other' }, { type: 'constructor' }, { message: '  ' }, { message: 'x'.repeat(4001) }, { email: 'a@b' }]) {
    assert.ok(read(change).error, JSON.stringify(change).slice(0, 60));
  }
  assert.ok(script.read('not json', 'now', 'id').error);
  assert.equal(read({ website: 'spam' }).ignore, true);
});

test('nothing sent can run as a formula', () => {
  const { row } = read({ message: '=HYPERLINK("http://x","y")', version: '+1', where: '@here', system: { os: '-x' }, errors: ['=1+1'] });
  for (const value of row) assert.doesNotMatch(String(value), /^[=+\-@]/);
});

test('takes the picture from when it failed too', () => {
  assert.equal(read({ failureScreenshot: '/9j/4AAQ' }).failure, '/9j/4AAQ');
  assert.equal(read({ failureScreenshot: '<x>' }).failure, '');
});

test('keeps how often, and site names only', () => {
  const at = (name) => script.HEADERS.indexOf(name);
  const { row } = read({ often: 'every', sites: ['example.com', 'https://a.com/x?token=1', '=1', 5] });
  assert.equal(row[at('How often')], 'Every time');
  assert.equal(row[at('Sites')], 'https://example.com');
  assert.equal(read({ often: 'constructor' }).row[at('How often')], '');
});

test('keeps only a JPEG of a sensible size', () => {
  assert.equal(read({ screenshot: '/9j/4AAQSkZJRg==' }).screenshot, '/9j/4AAQSkZJRg==');
  for (const screenshot of ['iVBORw0KGgo=', '/9j/<script>', '/9j/' + 'A'.repeat(2_100_001)]) assert.equal(read({ screenshot }).screenshot, '');
});

test('setup builds a tab for each app, and a post lands on its own', () => {
  const written = [];
  const sheets = new Map();
  // Stands in for Google's objects: any method chains, and the few that answer are named.
  const any = (name) => {
    const proxy = new Proxy(function () {}, {
      get: (_, key) => ({ getMaxRows: () => 1000, getLastRow: () => 0, getFilter: () => null }[key]
        ?? (key === 'appendRow' ? (row) => written.push([name, row]) : () => proxy)),
    });
    return proxy;
  };
  const book = { getSheetByName: (n) => sheets.get(n) ?? null, insertSheet: (n) => (sheets.set(n, any(n)), sheets.get(n)), deleteSheet() {}, setActiveSheet() {} };
  Object.assign(script, {
    SpreadsheetApp: { getActive: () => book, newDataValidation: () => any('rule'), newConditionalFormatRule: () => any('colour') },
    DriveApp: { getFoldersByName: () => ({ hasNext: () => true, next: () => any('folder') }) },
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
    Utilities: { getUuid: () => 'abcdefgh-1' },
    CacheService: { getScriptCache: () => ({ get: () => null, put() {} }) },
    PropertiesService: { getScriptProperties: () => ({ getProperty: () => null, setProperty() {} }) },
    ContentService: { createTextOutput: (text) => ({ setMimeType: () => text }), MimeType: {} },
  });
  script.setup();
  assert.deepEqual([...sheets.keys()], ['Overview', 'Haul', 'Story Maker', 'VLX', 'Shepherd X', 'Camo', 'FrameoRelay']);
  const reply = script.doPost({ postData: { contents: JSON.stringify({ ...good, product: 'story-maker' }) } });
  assert.equal(JSON.parse(reply).ok, true);
  assert.equal(written[0][0], 'Story Maker');
});
