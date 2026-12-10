const crypto = require('crypto');
const { cloneJson } = require('../utils/canonical');

class ScenarioModel {
  constructor(db) {
    this.db = db;
    this.collectionName = 'scenarios';
  }

  list() {
    return this.db.getCollection(this.collectionName).map((s) => cloneJson(s));
  }

  findById(id) {
    const found = this.db.getCollection(this.collectionName).find((s) => s.id === id);
    return found ? cloneJson(found) : null;
  }

  async create(input) {
    const now = new Date().toISOString();
    const id = input.id || `SCN-${crypto.randomUUID().slice(0, 8)}`;
    const existing = this.db.getCollection(this.collectionName).find((s) => s.id === id);
    if (existing) {
      const err = new Error(`Scenario with id "${id}" already exists`);
      err.status = 409;
      throw err;
    }

    const record = {
      id,
      name: input.name || input.night || `Scenario ${id}`,
      night: input.night || id,
      path: input.path || 'custom',
      description: input.description || '',
      waves: Array.isArray(input.waves) ? input.waves : [],
      saved_reference: input.saved_reference ?? null,
      saved_if_answered: input.saved_if_answered ?? null,
      night_taka: input.night_taka ?? null,
      deliveries: Array.isArray(input.deliveries) ? input.deliveries : [],
      isBuiltin: Boolean(input.isBuiltin),
      lastRunResult: null,
      createdAt: now,
      updatedAt: now
    };

    this.db.getCollection(this.collectionName).push(record);
    await this.db.flush();
    return cloneJson(record);
  }

  async update(id, patch) {
    const col = this.db.getCollection(this.collectionName);
    const idx = col.findIndex((s) => s.id === id);
    if (idx === -1) return null;

    const current = col[idx];
    const updated = {
      ...current,
      name: patch.name !== undefined ? patch.name : current.name,
      night: patch.night !== undefined ? patch.night : current.night,
      path: patch.path !== undefined ? patch.path : current.path,
      description: patch.description !== undefined ? patch.description : current.description,
      waves: patch.waves !== undefined ? patch.waves : current.waves,
      saved_reference: patch.saved_reference !== undefined ? patch.saved_reference : current.saved_reference,
      saved_if_answered: patch.saved_if_answered !== undefined ? patch.saved_if_answered : current.saved_if_answered,
      night_taka: patch.night_taka !== undefined ? patch.night_taka : current.night_taka,
      deliveries: patch.deliveries !== undefined ? patch.deliveries : current.deliveries,
      lastRunResult: patch.lastRunResult !== undefined ? patch.lastRunResult : current.lastRunResult,
      updatedAt: new Date().toISOString()
    };

    col[idx] = updated;
    await this.db.flush();
    return cloneJson(updated);
  }

  async remove(id) {
    const col = this.db.getCollection(this.collectionName);
    const idx = col.findIndex((s) => s.id === id);
    if (idx === -1) return false;
    col.splice(idx, 1);
    await this.db.flush();
    return true;
  }
}

module.exports = { ScenarioModel };
