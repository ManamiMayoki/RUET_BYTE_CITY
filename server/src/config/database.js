const fs = require('fs');
const fsp = require('fs/promises');
const path = require('path');

/**
 * Atomic JSON file-backed database store for Night Watch persisted resources.
 * Serializes writes per store instance to guarantee crash-safe persistence
 * with zero native compilation dependencies on Alpine/Node 20.
 */
class JsonDatabase {
  constructor(dataDir) {
    this.dataDir = dataDir;
    this.filePath = path.join(dataDir, 'nightwatch-store.json');
    this.state = {
      rulesets: [],
      scenarios: [],
      sessions: []
    };
    this.writeQueue = Promise.resolve();
    this.initialized = false;
  }

  async init(seedFn) {
    if (this.initialized) return;
    await fsp.mkdir(this.dataDir, { recursive: true });

    try {
      const raw = await fsp.readFile(this.filePath, 'utf8');
      const parsed = JSON.parse(raw);
      this.state = {
        rulesets: Array.isArray(parsed.rulesets) ? parsed.rulesets : [],
        scenarios: Array.isArray(parsed.scenarios) ? parsed.scenarios : [],
        sessions: Array.isArray(parsed.sessions) ? parsed.sessions : []
      };
    } catch (err) {
      if (err.code !== 'ENOENT') {
        throw err;
      }
      if (typeof seedFn === 'function') {
        await seedFn(this);
      }
      await this.flush();
    }

    if (typeof seedFn === 'function' && this.state.scenarios.length === 0 && this.state.rulesets.length === 0) {
      await seedFn(this);
      await this.flush();
    }

    this.initialized = true;
  }

  getCollection(name) {
    if (!this.state[name]) {
      this.state[name] = [];
    }
    return this.state[name];
  }

  setCollection(name, items) {
    this.state[name] = items;
  }

  async flush() {
    if (this.pendingFlush) {
      this.needsSecondFlush = true;
      return this.pendingFlush;
    }
    this.pendingFlush = (async () => {
      do {
        this.needsSecondFlush = false;
        this.writeQueue = this.writeQueue.then(async () => {
          await fsp.mkdir(this.dataDir, { recursive: true });
          const tmpPath = `${this.filePath}.${process.pid}.${Date.now()}.tmp`;
          const payload = JSON.stringify(this.state, null, 2);
          await fsp.writeFile(tmpPath, payload, 'utf8');
          await fsp.rename(tmpPath, this.filePath);
        });
        await this.writeQueue;
      } while (this.needsSecondFlush);
    })().finally(() => {
      this.pendingFlush = null;
    });
    return this.pendingFlush;
  }

  /**
   * Synchronous fallback check for diagnostics.
   */
  existsOnDisk() {
    return fs.existsSync(this.filePath);
  }
}

module.exports = { JsonDatabase };
