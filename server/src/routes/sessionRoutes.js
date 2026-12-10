const express = require('express');

function createSessionRoutes(sessionController) {
  const router = express.Router();
  router.get('/sessions', sessionController.list);
  router.get('/sessions/:id', sessionController.getById);
  router.post('/sessions', sessionController.create);
  router.put('/sessions/:id', sessionController.update);
  router.patch('/sessions/:id', sessionController.update);
  router.delete('/sessions/:id', sessionController.remove);
  router.post('/sessions/:id/events', sessionController.dispatchEvent);
  return router;
}

module.exports = { createSessionRoutes };
