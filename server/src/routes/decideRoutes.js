const express = require('express');

function createDecideRoutes(decideController) {
  const router = express.Router();
  router.get('/health', decideController.health);
  router.get('/api/health', decideController.apiHealth);
  router.post('/decide', decideController.decide);
  return router;
}

module.exports = { createDecideRoutes };
