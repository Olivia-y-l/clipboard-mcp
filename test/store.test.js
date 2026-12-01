import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ClipboardStore } from '../src/store.js';

function setup(t, options = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'clipboard-mcp-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  let clock = 1_700_000_000_000;
  const store = new ClipboardStore({
    file: join(dir, 'history.json'),
    now: () => (clock += 1000),
    ...options,
  });
  return { dir, store };
}

test('adds newest first and persists across restarts', (t) => {
  const { dir, store } = setup(t);
  store.add('first');
  store.add('second');
  store.add('third');

  assert.deepEqual(store.list().map((entry) => entry.text), ['third', 'second', 'first']);

  const reloaded = new ClipboardStore({ file: join(dir, 'history.json') });
  assert.equal(reloaded.list().length, 3);
  assert.equal(reloaded.list()[0].text, 'third');
});

test('deduplicates consecutive copies', (t) => {
  const { store } = setup(t);
  const first = store.add('same');
  const second = store.add('same');
  assert.equal(store.list().length, 1);
  assert.equal(first.id, second.id);
});

test('ignores blank or non-string clipboard data', (t) => {
  const { store } = setup(t);
  assert.equal(store.add('   '), null);
  assert.equal(store.add(''), null);
  assert.equal(store.add(null), null);
  assert.equal(store.list().length, 0);
});

test('truncates huge entries but keeps the original length', (t) => {
  const { store } = setup(t, { maxChars: 5 });
  const entry = store.add('abcdefghij');
  assert.equal(entry.text, 'abcde');
  assert.equal(entry.length, 10);
  assert.equal(entry.truncated, true);
});

test('caps history at the limit', (t) => {
  const { store, dir } = setup(t, { limit: 3 });
  for (const text of ['a', 'b', 'c', 'd', 'e']) store.add(text);
  assert.deepEqual(store.list().map((entry) => entry.text), ['e', 'd', 'c']);
  const reloaded = new ClipboardStore({ file: join(dir, 'history.json'), limit: 3 });
  assert.equal(reloaded.list().length, 3);
});

test('filters by query and since', (t) => {
  const { store } = setup(t);
  store.add('https://example.com/login');
  store.add('const token = "abc"');
  store.add('https://example.com/docs');

  assert.equal(store.list({ query: 'EXAMPLE.com' }).length, 2);
  assert.equal(store.list({ query: 'token' }).length, 1);

  const midpoint = store.list()[1].copiedAt;
  assert.equal(store.list({ since: midpoint }).length, 2);
  assert.equal(store.list({ since: midpoint + 1 }).length, 1);
});

test('clears history and persists the empty state', (t) => {
  const { store, dir } = setup(t);
  store.add('one');
  store.add('two');
  assert.equal(store.clear(), 2);
  assert.equal(store.list().length, 0);

  const reloaded = new ClipboardStore({ file: join(dir, 'history.json') });
  assert.equal(reloaded.list().length, 0);
});

test('corrupt json does not crash startup', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'clipboard-mcp-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const file = join(dir, 'history.json');
  writeFileSync(file, '{not json');
  const store = new ClipboardStore({ file });
  assert.deepEqual(store.list(), []);
});

test('history file is private on POSIX', { skip: process.platform === 'win32' }, (t) => {
  const { dir, store } = setup(t);
  store.add('secret');
  assert.equal(statSync(join(dir, 'history.json')).mode & 0o777, 0o600);
});

test('stats reports count and file', (t) => {
  const { store } = setup(t);
  store.add('one');
  const stats = store.stats();
  assert.equal(stats.entries, 1);
  assert.ok(stats.bytes > 0);
  assert.equal(stats.oldest, stats.newest);
});
