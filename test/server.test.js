import test from 'node:test';
import assert from 'node:assert/strict';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { createServer } from '../src/server.js';
import { ClipboardStore } from '../src/store.js';

async function connect(t, { initial = 'initial clipboard' } = {}) {
  const state = { value: initial };
  const clipboard = {
    read: async () => state.value,
    write: async (text) => {
      state.value = text;
    },
  };
  const store = new ClipboardStore({ limit: 10, maxChars: 1000 });
  const server = createServer({ store, clipboard, now: () => 1_700_000_000_000 });
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: 'clipboard-mcp-test', version: '0.0.0' });
  await Promise.all([server.connect(serverTransport), client.connect(clientTransport)]);
  t.after(async () => {
    await client.close();
    await server.close();
  });
  return { client, store, state };
}

function textOf(result) {
  return result.content.map((item) => item.text || '').join('\n');
}

test('exposes the expected tools', async (t) => {
  const { client } = await connect(t);
  const { tools } = await client.listTools();
  const names = tools.map((tool) => tool.name).sort();
  assert.deepEqual(names, [
    'clear_clipboard_history',
    'clipboard_history',
    'clipboard_stats',
    'read_clipboard',
    'write_clipboard',
  ]);
  for (const tool of tools) {
    assert.ok(tool.description.length > 20);
  }
});

test('read_clipboard returns text and records it', async (t) => {
  const { client, store } = await connect(t, { initial: 'the error I copied' });
  const result = await client.callTool({ name: 'read_clipboard', arguments: {} });
  assert.equal(textOf(result), 'the error I copied');
  assert.equal(store.list()[0].text, 'the error I copied');
});

test('read_clipboard explains an empty clipboard', async (t) => {
  const { client } = await connect(t, { initial: '   ' });
  const result = await client.callTool({ name: 'read_clipboard', arguments: {} });
  assert.match(textOf(result), /empty/i);
});

test('write_clipboard updates the clipboard and history', async (t) => {
  const { client, state, store } = await connect(t);
  const result = await client.callTool({
    name: 'write_clipboard',
    arguments: { text: 'npm test' },
  });
  assert.equal(state.value, 'npm test');
  assert.match(textOf(result), /Copied 8 characters/);
  assert.equal(store.list()[0].text, 'npm test');
});

test('clipboard_history previews, filters and survives empty results', async (t) => {
  const { client, store } = await connect(t);
  store.add('https://example.com/one');
  store.add('{"token": "abc"}');
  store.add('https://example.com/two');

  const all = await client.callTool({ name: 'clipboard_history', arguments: { limit: 1 } });
  const allText = textOf(all);
  assert.match(allText, /1 of 3 entries/);
  assert.match(allText, /example\.com\/two/);
  assert.ok(!allText.includes('"token"'));

  const filtered = await client.callTool({
    name: 'clipboard_history',
    arguments: { query: 'TOKEN' },
  });
  assert.match(textOf(filtered), /"token": "abc"/);

  const missing = await client.callTool({
    name: 'clipboard_history',
    arguments: { query: 'nope' },
  });
  assert.match(textOf(missing), /No clipboard entries match/);
});

test('clipboard_history accepts relative and ISO windows', async (t) => {
  const { client, store } = await connect(t);
  store.add('recent', 1_700_000_000_000 - 60_000);
  store.add('old', 1_700_000_000_000 - 10 * 86_400_000);

  const relative = await client.callTool({
    name: 'clipboard_history',
    arguments: { since: '1h' },
  });
  assert.match(textOf(relative), /recent/);
  assert.ok(!textOf(relative).includes('old'));

  const iso = await client.callTool({
    name: 'clipboard_history',
    arguments: { since: new Date(1_700_000_000_000 - 5 * 86_400_000).toISOString() },
  });
  assert.match(textOf(iso), /recent/);
  assert.ok(!textOf(iso).includes('old'));

  const bad = await client.callTool({
    name: 'clipboard_history',
    arguments: { since: 'whenever' },
  });
  assert.equal(bad.isError, true);
});

test('clearing history requires explicit confirmation', async (t) => {
  const { client, store } = await connect(t);
  store.add('one');

  const refused = await client.callTool({
    name: 'clear_clipboard_history',
    arguments: {},
  });
  assert.equal(refused.isError, true);
  assert.match(textOf(refused), /confirm=true/);
  assert.equal(store.list().length, 1);

  const cleared = await client.callTool({
    name: 'clear_clipboard_history',
    arguments: { confirm: true },
  });
  assert.match(textOf(cleared), /Cleared 1 clipboard entry/);
  assert.equal(store.list().length, 0);
});

test('clipboard_stats describes the store', async (t) => {
  const { client, store } = await connect(t);
  store.add('one');
  const result = await client.callTool({ name: 'clipboard_stats', arguments: {} });
  const text = textOf(result);
  assert.match(text, /entries: 1 \/ 10/);
  assert.match(text, /memory only/);
});
