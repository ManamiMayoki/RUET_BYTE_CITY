const crypto = require('crypto');
const { compileRuleset } = require('../services/ruleCompiler');
const { cloneJson } = require('../utils/canonical');

class RulesetModel {
  constructor(db) {
    this.db = db;
    this.collectionName = 'rulesets';
  }

  list() {
    return this.db.getCollection(this.collectionName).map((r) => cloneJson(r));
  }

  findById(id) {
    const found = this.db.getCollection(this.collectionName).find((r) => r.id === id);
    return found ? cloneJson(found) : null;
  }

  async create(input) {
    const now = new Date().toISOString();
    const id = input.id || `RS-${crypto.randomUUID().slice(0, 8)}`;
    const existing = this.db.getCollection(this.collectionName).find((r) => r.id === id);
    if (existing) {
      const err = new Error(`Ruleset with id "${id}" already exists`);
      err.status = 409;
      throw err;
    }

    const rulesetPayload = {
      version: input.version || `v1-${id}`,
      default: input.default || { decision: 'APPROVE', reason: 'NONE' },
      rules: Array.isArray(input.rules) ? input.rules : []
    };

    let compiledPreview = null;
    let compilationError = null;
    try {
      compiledPreview = compileRuleset(rulesetPayload);
    } catch (err) {
      compilationError = err.message;
    }

    const record = {
      id,
      name: input.name || rulesetPayload.version,
      description: input.description || '',
      tags: Array.isArray(input.tags) ? input.tags : [],
      version: rulesetPayload.version,
      default: rulesetPayload.default,
      rules: rulesetPayload.rules,
      compiledPreview,
      compilationError,
      createdAt: now,
      updatedAt: now
    };

    this.db.getCollection(this.collectionName).push(record);
    await this.db.flush();
    return cloneJson(record);
  }

  async update(id, patch) {
    const col = this.db.getCollection(this.collectionName);
    const idx = col.findIndex((r) => r.id === id);
    if (idx === -1) return null;

    const current = col[idx];
    const nextVersion = patch.version !== undefined ? patch.version : current.version;
    const nextDefault = patch.default !== undefined ? patch.default : current.default;
    const nextRules = patch.rules !== undefined ? patch.rules : current.rules;

    let compiledPreview = null;
    let compilationError = null;
    try {
      compiledPreview = compileRuleset({
        version: nextVersion,
        default: nextDefault,
        rules: nextRules
      });
    } catch (err) {
      compilationError = err.message;
    }

    const updated = {
      ...current,
      name: patch.name !== undefined ? patch.name : current.name,
      description: patch.description !== undefined ? patch.description : current.description,
      tags: patch.tags !== undefined ? patch.tags : current.tags,
      version: nextVersion,
      default: nextDefault,
      rules: nextRules,
      compiledPreview,
      compilationError,
      updatedAt: new Date().toISOString()
    };

    col[idx] = updated;
    await this.db.flush();
    return cloneJson(updated);
  }

  async remove(id) {
    const col = this.db.getCollection(this.collectionName);
    const idx = col.findIndex((r) => r.id === id);
    if (idx === -1) return false;
    col.splice(idx, 1);
    await this.db.flush();
    return true;
  }
}

module.exports = { RulesetModel };
