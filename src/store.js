import {
  chmodSync,
  mkdirSync,
  readFileSync,
  renameSync,
  writeFileSync,
  existsSync,
  statSync,
} from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname } from 'node:path';

const VERSION = 1;

function fingerprint(text) {
  return createHash('sha256').update(text).digest('hex').slice(0, 8);
}

function isEntry(value) {
  return (
    value &&
    typeof value === 'object' &&
    typeof value.text === 'string' &&
    Number.isFinite(value.copiedAt)
  );
}

/**
 * A bounded, deduplicated clipboard history persisted as JSON.
 * No network, no database: one file the user can inspect or delete.
 */
export class ClipboardStore {
  constructor({ file, limit = 500, maxChars = 20_000, now = Date.now } = {}) {
    this.file = file || null;
    this.limit = Math.max(1, limit);
    this.maxChars = Math.max(1, maxChars);
    this.now = now;
    this.entries = [];
    this.load();
  }

  load() {
    if (!this.file || !existsSync(this.file)) return this;
    try {
      const parsed = JSON.parse(readFileSync(this.file, 'utf8'));
      const entries = Array.isArray(parsed) ? parsed : parsed?.entries;
      if (!Array.isArray(entries)) return this;
      this.entries = entries
        .filter(isEntry)
        .map((entry) => ({
          id: entry.id || `${entry.copiedAt.toString(36)}-${fingerprint(entry.text)}`,
          text: entry.text,
          copiedAt: entry.copiedAt,
          length: Number.isFinite(entry.length) ? entry.length : entry.text.length,
          truncated: Boolean(entry.truncated),
        }))
        .sort((a, b) => b.copiedAt - a.copiedAt)
        .slice(0, this.limit);
    } catch {
      this.entries = [];
    }
    return this;
  }

  save() {
    if (!this.file) return;
    mkdirSync(dirname(this.file), { recursive: true, mode: 0o700 });
    const temp = `${this.file}.${process.pid}.tmp`;
    const payload = JSON.stringify({ version: VERSION, entries: this.entries });
    writeFileSync(temp, payload, { encoding: 'utf8', mode: 0o600 });
    renameSync(temp, this.file);
    try {
      chmodSync(this.file, 0o600);
    } catch {
      // Windows ACLs are not POSIX modes; best effort only.
    }
  }

  add(text, copiedAt = this.now()) {
    if (typeof text !== 'string' || text.trim() === '') return null;

    const latest = this.entries[0];
    if (latest && latest.text === text.slice(0, this.maxChars)) return latest;

    const overflow = text.length > this.maxChars;
    const stored = overflow ? text.slice(0, this.maxChars) : text;
    const entry = {
      id: `${copiedAt.toString(36)}-${fingerprint(stored)}`,
      text: stored,
      copiedAt,
      length: text.length,
      truncated: overflow,
    };

    this.entries.unshift(entry);
    if (this.entries.length > this.limit) this.entries.length = this.limit;
    this.save();
    return entry;
  }

  list({ limit = 20, query, since } = {}) {
    const needle = typeof query === 'string' && query.trim() ? query.toLowerCase() : null;
    const cutoff = Number.isFinite(since) ? since : null;
    const result = [];

    for (const entry of this.entries) {
      if (cutoff !== null && entry.copiedAt < cutoff) continue;
      if (needle && !entry.text.toLowerCase().includes(needle)) continue;
      result.push({ ...entry });
      if (result.length >= limit) break;
    }

    return result;
  }

  clear() {
    const removed = this.entries.length;
    this.entries = [];
    this.save();
    return removed;
  }

  stats() {
    const newest = this.entries[0]?.copiedAt ?? null;
    const oldest = this.entries[this.entries.length - 1]?.copiedAt ?? null;
    return {
      entries: this.entries.length,
      limit: this.limit,
      maxChars: this.maxChars,
      oldest,
      newest,
      file: this.file,
      bytes: this.file && existsSync(this.file) ? statSync(this.file).size : 0,
    };
  }
}
