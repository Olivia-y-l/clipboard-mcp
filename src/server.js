import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';

const READ_LIMIT = 20_000;
const WRITE_LIMIT = 200_000;
const PREVIEW = 320;
const FULL_ENTRY_LIMIT = 4_000;

function relativeToMs(value, now) {
  const match = /^(\d+)\s*(m|h|d|w)$/i.exec(value.trim());
  if (match) {
    const amount = Number(match[1]);
    const unit = { m: 60_000, h: 3_600_000, d: 86_400_000, w: 604_800_000 }[match[2].toLowerCase()];
    return now - amount * unit;
  }
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function preview(text) {
  const flat = text.replace(/\s+/g, ' ').trim();
  return flat.length > PREVIEW ? `${flat.slice(0, PREVIEW)}…` : flat;
}

function isoTime(ms) {
  return new Date(ms).toISOString().replace('.000Z', 'Z');
}

function errorResult(message) {
  return { content: [{ type: 'text', text: message }], isError: true };
}

export function createServer({
  store,
  clipboard,
  now = Date.now,
  pollMs = 1500,
  version = '0.1.0',
} = {}) {
  const server = new McpServer({ name: 'clipboard-mcp', version });

  server.registerTool(
    'read_clipboard',
    {
      title: 'Read clipboard',
      description:
        'Read the current text on the system clipboard. Use this when the user says "look at what I copied", "the error I just copied", or pastes something without including it. The read is also recorded in local history.',
      inputSchema: {},
      annotations: { readOnlyHint: false, openWorldHint: false },
    },
    async () => {
      try {
        const text = await clipboard.read();
        if (!text || !text.trim()) {
          return { content: [{ type: 'text', text: 'The clipboard is empty (or holds non-text data).' }] };
        }
        store.add(text);
        if (text.length > READ_LIMIT) {
          return {
            content: [
              {
                type: 'text',
                text: `${text.slice(0, READ_LIMIT)}\n\n[truncated: clipboard had ${text.length} characters, showing the first ${READ_LIMIT}]`,
              },
            ],
          };
        }
        return { content: [{ type: 'text', text }] };
      } catch (error) {
        return errorResult(
          `Could not read the clipboard: ${error.message}. On Linux, install xsel and make sure a display is available.`,
        );
      }
    },
  );

  server.registerTool(
    'write_clipboard',
    {
      title: 'Write clipboard',
      description:
        'Replace the system clipboard with text, so the user can paste it elsewhere. Use for code snippets, commands or links the user explicitly wants copied.',
      inputSchema: {
        text: z.string().min(1).describe('Text to place on the clipboard'),
      },
      annotations: { readOnlyHint: false, openWorldHint: false },
    },
    async ({ text }) => {
      if (text.length > WRITE_LIMIT) {
        return errorResult(`Refusing to copy ${text.length} characters (limit ${WRITE_LIMIT}).`);
      }
      try {
        await clipboard.write(text);
        const entry = store.add(text);
        return {
          content: [
            {
              type: 'text',
              text: `Copied ${text.length} characters to the clipboard${entry ? ' and history' : ''}.`,
            },
          ],
        };
      } catch (error) {
        return errorResult(
          `Could not write the clipboard: ${error.message}. On Linux, install xsel and make sure a display is available.`,
        );
      }
    },
  );

  server.registerTool(
    'clipboard_history',
    {
      title: 'Search clipboard history',
      description:
        'List or search clipboard entries captured while this server was running, newest first. Use when the user refers to something copied earlier ("the URL from before", "that JSON I copied") without pasting it.',
      inputSchema: {
        limit: z.number().int().min(1).max(100).default(10).describe('How many entries to return'),
        query: z.string().optional().describe('Case-insensitive substring to search for'),
        since: z
          .string()
          .optional()
          .describe('ISO timestamp, or a relative window such as 30m, 6h, 2d, 1w'),
        full: z
          .boolean()
          .default(false)
          .describe('Return up to 4000 characters per entry instead of a 320-character preview'),
      },
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async ({ limit, query, since, full }) => {
      let cutoff;
      if (since) {
        cutoff = relativeToMs(since, now());
        if (cutoff === null) {
          return errorResult(`Could not parse since="${since}". Use an ISO date or 30m / 6h / 2d / 1w.`);
        }
      }

      const entries = store.list({ limit, query, since: cutoff });
      const total = store.entries.length;
      if (entries.length === 0) {
        return {
          content: [
            {
              type: 'text',
              text: query
                ? `No clipboard entries match "${query}". ${total} entries are stored.`
                : 'Clipboard history is empty. Entries are captured while this server is running.',
            },
          ],
        };
      }

      const lines = [
        `Clipboard history — ${entries.length} of ${total} entries (newest first)`,
        '',
      ];
      entries.forEach((entry, index) => {
        const flags = entry.truncated ? ' · stored truncated' : '';
        lines.push(`${index + 1}. ${isoTime(entry.copiedAt)} · ${entry.length} chars${flags}`);
        if (full) {
          const body =
            entry.text.length > FULL_ENTRY_LIMIT
              ? `${entry.text.slice(0, FULL_ENTRY_LIMIT)}\n[entry clipped at ${FULL_ENTRY_LIMIT} chars]`
              : entry.text;
          lines.push(body);
        } else {
          lines.push(preview(entry.text));
        }
        if (index < entries.length - 1) lines.push('---');
      });

      return { content: [{ type: 'text', text: lines.join('\n') }] };
    },
  );

  server.registerTool(
    'clear_clipboard_history',
    {
      title: 'Clear clipboard history',
      description:
        'Delete all stored clipboard history. Requires confirm=true. This does not change the current clipboard contents. Destructive and irreversible.',
      inputSchema: {
        confirm: z.boolean().default(false).describe('Must be true to actually delete history'),
      },
      annotations: { readOnlyHint: false, destructiveHint: true, openWorldHint: false },
    },
    async ({ confirm }) => {
      if (!confirm) {
        return errorResult(
          'Refusing to clear history without confirm=true. The current clipboard is never touched by this tool.',
        );
      }
      const removed = store.clear();
      return {
        content: [{ type: 'text', text: `Cleared ${removed} clipboard ${removed === 1 ? 'entry' : 'entries'}.` }],
      };
    },
  );

  server.registerTool(
    'clipboard_stats',
    {
      title: 'Clipboard server status',
      description:
        'Show clipboard history size, storage path and polling configuration. Use for troubleshooting an MCP setup.',
      inputSchema: {},
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async () => {
      const stats = store.stats();
      const lines = [
        'clipboard-mcp status',
        `entries: ${stats.entries} / ${stats.limit}`,
        `max chars per entry: ${stats.maxChars}`,
        `oldest: ${stats.oldest ? isoTime(stats.oldest) : '—'}`,
        `newest: ${stats.newest ? isoTime(stats.newest) : '—'}`,
        `history file: ${stats.file || '(memory only)'}`,
        `history bytes: ${stats.bytes}`,
        `poll interval: ${pollMs} ms`,
        `platform: ${process.platform} · node ${process.version}`,
      ];
      return { content: [{ type: 'text', text: lines.join('\n') }] };
    },
  );

  return server;
}
