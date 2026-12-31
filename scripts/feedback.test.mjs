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

test('keeps only a JPEG of a sensible size', () => {
  assert.equal(read({ screenshot: '/9j/4AAQSkZJRg==' }).screenshot, '/9j/4AAQSkZJRg==');
  for (const screenshot of ['iVBORw0KGgo=', '/9j/<script>', '/9j/' + 'A'.repeat(2_100_001)]) assert.equal(read({ screenshot }).screenshot, '');
});
