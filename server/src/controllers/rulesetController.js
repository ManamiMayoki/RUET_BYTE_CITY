const { compileRuleset, compileRule } = require('../services/ruleCompiler');
const { KEYWORD_CATALOG_METADATA, VALID_DECISIONS, VALID_REASONS } = require('../services/keywordCatalog');
const { extractReferencedFacts } = require('../services/featureEngine');

function validateRulesetBody(body, requireAll = true) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return 'Request body must be a JSON object';
  }
  if (requireAll && (!body.name || typeof body.name !== 'string')) {
    return 'Field "name" is required and must be a non-empty string';
  }
  if (body.default !== undefined) {
    if (
      typeof body.default !== 'object' ||
      !VALID_DECISIONS.has(body.default.decision) ||
      !VALID_REASONS.has(body.default.reason)
    ) {
      return 'Field "default" must have valid decision and reason';
    }
  }
  if (body.rules !== undefined) {
    if (!Array.isArray(body.rules)) {
      return 'Field "rules" must be an array';
    }
    for (const r of body.rules) {
      if (!r || typeof r !== 'object' || !r.id || typeof r.priority !== 'number' || typeof r.text !== 'string') {
        return 'Each rule must include id, numeric priority, and English text';
      }
    }
  }
  return null;
}

function createRulesetController(rulesetModel) {
  return {
    list(_req, res) {
      const items = rulesetModel.list();
      return res.status(200).json({ rulesets: items, count: items.length });
    },

    getById(req, res) {
      const item = rulesetModel.findById(req.params.id);
      if (!item) {
        return res.status(404).json({ error: 'NOT_FOUND', message: 'Ruleset not found' });
      }
      return res.status(200).json(item);
    },

    async create(req, res, next) {
      try {
        const errMsg = validateRulesetBody(req.body, true);
        if (errMsg) {
          return res.status(400).json({ error: 'VALIDATION_ERROR', message: errMsg });
        }
        const created = await rulesetModel.create(req.body);
        return res.status(201).json(created);
      } catch (err) {
        return next(err);
      }
    },

    async update(req, res, next) {
      try {
        const isFullPut = req.method === 'PUT';
        const errMsg = validateRulesetBody(req.body, isFullPut);
        if (errMsg) {
          return res.status(400).json({ error: 'VALIDATION_ERROR', message: errMsg });
        }
        const updated = await rulesetModel.update(req.params.id, req.body);
        if (!updated) {
          return res.status(404).json({ error: 'NOT_FOUND', message: 'Ruleset not found' });
        }
        return res.status(200).json(updated);
      } catch (err) {
        return next(err);
      }
    },

    async remove(req, res, next) {
      try {
        const deleted = await rulesetModel.remove(req.params.id);
        if (!deleted) {
          return res.status(404).json({ error: 'NOT_FOUND', message: 'Ruleset not found' });
        }
        return res.status(200).json({ deleted: true, id: req.params.id });
      } catch (err) {
        return next(err);
      }
    },

    compile(req, res) {
      try {
        const body = req.body;
        if (!body || typeof body !== 'object') {
          return res.status(400).json({ error: 'VALIDATION_ERROR', message: 'Provide a ruleset or single rule object' });
        }

        if (typeof body.text === 'string' && !Array.isArray(body.rules)) {
          const single = compileRule({
            id: body.id || 'R-PREVIEW',
            priority: typeof body.priority === 'number' ? body.priority : 10,
            enabled: body.enabled !== false,
            text: body.text
          });
          const refs = extractReferencedFacts([single]);
          return res.status(200).json({
            valid: true,
            compiledRule: single,
            referencedFacts: refs
          });
        }

        const compiled = compileRuleset({
          version: body.version || 'preview',
          default: body.default || { decision: 'APPROVE', reason: 'NONE' },
          rules: Array.isArray(body.rules) ? body.rules : []
        });
        const refs = extractReferencedFacts(compiled.enabledSorted);
        return res.status(200).json({
          valid: true,
          compiled,
          referencedFacts: refs
        });
      } catch (err) {
        return res.status(422).json({
          valid: false,
          error: 'COMPILATION_FAILED',
          message: err.message
        });
      }
    },

    keywords(_req, res) {
      return res.status(200).json(KEYWORD_CATALOG_METADATA);
    }
  };
}

module.exports = { createRulesetController };
