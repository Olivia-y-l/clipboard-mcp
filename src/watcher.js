/**
 * Polls the OS clipboard and reports changes. Polling is deliberate: it is
 * dependency-free, works on every platform, and the interval is configurable.
 */
export class ClipboardWatcher {
  constructor({ read, onChange, intervalMs = 1500, onError } = {}) {
    this.read = read;
    this.onChange = onChange;
    this.intervalMs = Math.max(250, intervalMs);
    this.onError = onError || (() => {});
    this.timer = null;
    this.polling = false;
    this.lastSeen = null;
  }

  async poll() {
    if (this.polling || !this.read) return;
    this.polling = true;
    try {
      const text = await this.read();
      if (typeof text !== 'string' || text.trim() === '') return;
      if (text === this.lastSeen) return;
      this.lastSeen = text;
      await this.onChange(text);
    } catch (error) {
      this.onError(error);
    } finally {
      this.polling = false;
    }
  }

  start() {
    if (this.timer) return this;
    this.poll();
    this.timer = setInterval(() => this.poll(), this.intervalMs);
    return this;
  }

  stop() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    return this;
  }
}
