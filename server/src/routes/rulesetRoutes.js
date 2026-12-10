const express = require('express');

function createRulesetRoutes(rulesetController) {
  const router = express.Router();
  router.post('/rulesets/compile', rulesetController.compile);
  router.get('/rulesets', rulesetController.list);
  router.get('/rulesets/:id', rulesetController.getById);
  router.post('/rulesets', rulesetController.create);
  router.put('/rulesets/:id', rulesetController.update);
  router.patch('/rulesets/:id', rulesetController.update);
  router.delete('/rulesets/:id', rulesetController.remove);
  router.get('/keywords', rulesetController.keywords);
  return router;
}

module.exports = { createRulesetRoutes };
