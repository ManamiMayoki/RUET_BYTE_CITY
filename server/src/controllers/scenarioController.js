const { runScenario } = require('../services/scenarioRunner');
const night0Data = require('../config/night0.seed.json');
const { cloneJson } = require('../utils/canonical');

function validateScenarioBody(body, requireAll = true) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return 'Request body must be a JSON object';
  }
  if (requireAll && (!body.name || typeof body.name !== 'string')) {
    return 'Field "name" is required and must be a non-empty string';
  }
  if (body.deliveries !== undefined && !Array.isArray(body.deliveries)) {
    return 'Field "deliveries" must be an array';
  }
  if (body.waves !== undefined && !Array.isArray(body.waves)) {
    return 'Field "waves" must be an array';
  }
  return null;
}

function createScenarioController(scenarioModel) {
  return {
    list(_req, res) {
      const scenarios = scenarioModel.list();
      return res.status(200).json({ scenarios, count: scenarios.length });
    },

    getById(req, res) {
      const item = scenarioModel.findById(req.params.id);
      if (!item) {
        return res.status(404).json({ error: 'NOT_FOUND', message: 'Scenario not found' });
      }
      return res.status(200).json(item);
    },

    async create(req, res, next) {
      try {
        const errMsg = validateScenarioBody(req.body, true);
        if (errMsg) {
          return res.status(400).json({ error: 'VALIDATION_ERROR', message: errMsg });
        }
        const created = await scenarioModel.create(req.body);
        return res.status(201).json(created);
      } catch (err) {
        return next(err);
      }
    },

    async update(req, res, next) {
      try {
        const errMsg = validateScenarioBody(req.body, req.method === 'PUT');
        if (errMsg) {
          return res.status(400).json({ error: 'VALIDATION_ERROR', message: errMsg });
        }
        const updated = await scenarioModel.update(req.params.id, req.body);
        if (!updated) {
          return res.status(404).json({ error: 'NOT_FOUND', message: 'Scenario not found' });
        }
        return res.status(200).json(updated);
      } catch (err) {
        return next(err);
      }
    },

    async remove(req, res, next) {
      try {
        const deleted = await scenarioModel.remove(req.params.id);
        if (!deleted) {
          return res.status(404).json({ error: 'NOT_FOUND', message: 'Scenario not found' });
        }
        return res.status(200).json({ deleted: true, id: req.params.id });
      } catch (err) {
        return next(err);
      }
    },

    async runById(req, res, next) {
      try {
        const scenario = scenarioModel.findById(req.params.id);
        if (!scenario) {
          return res.status(404).json({ error: 'NOT_FOUND', message: 'Scenario not found' });
        }
        const oooStaggerMs = req.body && typeof req.body.oooStaggerMs === 'number' ? req.body.oooStaggerMs : 15;
        const report = await runScenario(scenario, { oooStaggerMs });
        await scenarioModel.update(scenario.id, {
          lastRunResult: {
            passed: report.passed,
            passedDeliveries: report.passedDeliveries,
            totalDeliveries: report.totalDeliveries,
            passedChecks: report.passedChecks,
            totalChecks: report.totalChecks,
            ranAt: new Date().toISOString()
          }
        });
        return res.status(200).json(report);
      } catch (err) {
        return next(err);
      }
    },

    getNight0(_req, res) {
      return res.status(200).json(cloneJson(night0Data));
    },

    async runNight0(req, res, next) {
      try {
        const oooStaggerMs = req.body && typeof req.body.oooStaggerMs === 'number' ? req.body.oooStaggerMs : 15;
        const report = await runScenario(
          { ...cloneJson(night0Data), id: 'night-0-p03' },
          { oooStaggerMs }
        );
        const existing = scenarioModel.findById('night-0-p03');
        if (existing) {
          await scenarioModel.update('night-0-p03', {
            lastRunResult: {
              passed: report.passed,
              passedDeliveries: report.passedDeliveries,
              totalDeliveries: report.totalDeliveries,
              passedChecks: report.passedChecks,
              totalChecks: report.totalChecks,
              ranAt: new Date().toISOString()
            }
          });
        }
        return res.status(200).json(report);
      } catch (err) {
        return next(err);
      }
    }
  };
}

module.exports = { createScenarioController };
