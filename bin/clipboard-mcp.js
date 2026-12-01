#!/usr/bin/env node
import { mkdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { ClipboardStore } from '../src/store.js';
import { ClipboardWatcher } from '../src/watcher.js';
import { readClipboard, writeClipboard } from '../src/clipboard.js';
import { createServer } from '../src/server.js';

function positiveInt(value, fallback) {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : fallback;
}

const dataDir = process.env.CLIPBOARD_MCP_DIR || join(homedir(), '.clipboard-mcp');
const pollMs = positiveInt(process.env.CLIPBOARD_MCP_POLL_MS, 1500);
const limit = positiveInt(process.env.CLIPBOARD_MCP_LIMIT, 500);
const maxChars = positiveInt(process.env.CLIPBOARD_MCP_MAX_CHARS, 20_000);
const historyEnabled = process.env.CLIPBOARD_MCP_HISTORY !== 'off';

if (historyEnabled) mkdirSync(dataDir, { recursive: true, mode: 0o700 });

const store = new ClipboardStore({
  file: historyEnabled ? join(dataDir, 'history.json') : null,
  limit,
  maxChars,
});

const watcher = new ClipboardWatcher({
  read: readClipboard,
  intervalMs: pollMs,
  onChange: (text) => store.add(text),
  onError: (error) => console.error(`clipboard-mcp: clipboard read failed: ${error.message}`),
});

const server = createServer({
  store,
  clipboard: { read: readClipboard, write: writeClipboard },
  pollMs,
});

async function shutdown() {
  watcher.stop();
  try {
    await server.close();
  } catch {
    // already closed
  }
  process.exit(0);
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
process.stdin.on('end', shutdown);

await server.connect(new StdioServerTransport());
if (historyEnabled) {
  watcher.start();
  console.error(
    `clipboard-mcp: ready · ${dataDir} · polling every ${pollMs}ms · ${store.entries.length} entries`,
  );
} else {
  console.error('clipboard-mcp: ready · history disabled (CLIPBOARD_MCP_HISTORY=off)');
}
