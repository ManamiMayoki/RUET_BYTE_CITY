const express = require('express');

function createScenarioRoutes(scenarioController) {
  const router = express.Router();
  router.get('/night0', scenarioController.getNight0);
  router.post('/night0/run', scenarioController.runNight0);
  router.get('/scenarios', scenarioController.list);
  router.get('/scenarios/:id', scenarioController.getById);
  router.post('/scenarios', scenarioController.create);
  router.put('/scenarios/:id', scenarioController.update);
  router.patch('/scenarios/:id', scenarioController.update);
  router.delete('/scenarios/:id', scenarioController.remove);
  router.post('/scenarios/:id/run', scenarioController.runById);
  return router;
}

module.exports = { createScenarioRoutes };
