const express = require('express');
const { createDecideRoutes } = require('./decideRoutes');
const { createRulesetRoutes } = require('./rulesetRoutes');
const { createSessionRoutes } = require('./sessionRoutes');
const { createScenarioRoutes } = require('./scenarioRoutes');

function mountRoutes(app, controllers) {
  app.use('/', createDecideRoutes(controllers.decideController));

  const apiRouter = express.Router();
  apiRouter.use('/', createRulesetRoutes(controllers.rulesetController));
  apiRouter.use('/', createSessionRoutes(controllers.sessionController));
  apiRouter.use('/', createScenarioRoutes(controllers.scenarioController));

  app.use('/api', apiRouter);
}

module.exports = { mountRoutes };
