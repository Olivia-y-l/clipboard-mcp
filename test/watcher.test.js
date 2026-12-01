import test from 'node:test';
import assert from 'node:assert/strict';
import { ClipboardWatcher } from '../src/watcher.js';

test('reports each new clipboard value once', async () => {
  let current = 'alpha';
  const seen = [];
  const watcher = new ClipboardWatcher({
    read: async () => current,
    onChange: async (text) => seen.push(text),
  });

  await watcher.poll();
  await watcher.poll();
  current = 'beta';
  await watcher.poll();
  await watcher.poll();

  assert.deepEqual(seen, ['alpha', 'beta']);
});

test('ignores empty clipboard reads', async () => {
  let current = '';
  const seen = [];
  const watcher = new ClipboardWatcher({
    read: async () => current,
    onChange: async (text) => seen.push(text),
  });

  await watcher.poll();
  current = 'something';
  await watcher.poll();
  assert.deepEqual(seen, ['something']);
});

test('survives clipboard errors and keeps polling', async () => {
  let fail = true;
  const errors = [];
  const seen = [];
  const watcher = new ClipboardWatcher({
    read: async () => {
      if (fail) throw new Error('no display');
      return 'later';
    },
    onChange: async (text) => seen.push(text),
    onError: (error) => errors.push(error.message),
  });

  await watcher.poll();
  fail = false;
  await watcher.poll();

  assert.deepEqual(errors, ['no display']);
  assert.deepEqual(seen, ['later']);
});

test('start polls immediately and stop clears the timer', async () => {
  const seen = [];
  const watcher = new ClipboardWatcher({
    read: async () => 'initial',
    onChange: async (text) => seen.push(text),
    intervalMs: 1000,
  });

  watcher.start();
  await new Promise((resolve) => setTimeout(resolve, 20));
  assert.deepEqual(seen, ['initial']);
  assert.ok(watcher.timer);

  watcher.stop();
  assert.equal(watcher.timer, null);
});
