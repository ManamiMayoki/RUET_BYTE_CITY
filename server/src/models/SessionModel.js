const { cloneJson } = require('../utils/canonical');

/**
 * Persisted snapshot view of Night Watch sessions for CRUD management & inspection.
 */
class SessionModel {
  constructor(db) {
    this.db = db;
    this.collectionName = 'sessions';
  }

  list() {
    return this.db.getCollection(this.collectionName).map((s) => cloneJson(s));
  }

  findById(sessionId) {
    const found = this.db.getCollection(this.collectionName).find((s) => s.session_id === sessionId);
    return found ? cloneJson(found) : null;
  }

  async upsertSnapshot(snapshot) {
    const col = this.db.getCollection(this.collectionName);
    const idx = col.findIndex((s) => s.session_id === snapshot.session_id);
    const record = cloneJson(snapshot);
    if (idx === -1) {
      col.push(record);
    } else {
      col[idx] = { ...col[idx], ...record };
    }
    await this.db.flush();
    return cloneJson(record);
  }

  async updateMeta(sessionId, patch) {
    const col = this.db.getCollection(this.collectionName);
    const idx = col.findIndex((s) => s.session_id === sessionId);
    if (idx === -1) return null;
    col[idx] = {
      ...col[idx],
      label: patch.label !== undefined ? patch.label : col[idx].label,
      notes: patch.notes !== undefined ? patch.notes : col[idx].notes,
      updatedAt: new Date().toISOString()
    };
    await this.db.flush();
    return cloneJson(col[idx]);
  }

  async remove(sessionId) {
    const col = this.db.getCollection(this.collectionName);
    const idx = col.findIndex((s) => s.session_id === sessionId);
    if (idx === -1) return false;
    col.splice(idx, 1);
    await this.db.flush();
    return true;
  }
}

module.exports = { SessionModel };
