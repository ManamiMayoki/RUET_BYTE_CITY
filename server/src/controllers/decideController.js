function createDecideController(engine) {
  return {
    health(_req, res) {
      return res.status(200).json({ status: 'ok' });
    },

    apiHealth(_req, res) {
      return res.status(200).json({
        status: 'ok',
        service: 'night-watch-engine',
        activeSessions: engine.sessions.size,
        timestamp: new Date().toISOString()
      });
    },

    async decide(req, res, next) {
      try {
        const rawStr = req.rawBody ? req.rawBody.toString('utf8').trim() : '';
        if (!rawStr) {
          return res.status(400).json({ error: 'MALFORMED_JSON' });
        }

        const body = req.body;
        if (body === null || typeof body !== 'object' || Array.isArray(body)) {
          return res.status(400).json({ error: 'MALFORMED_JSON' });
        }

        const result = await engine.processEvent(body);
        return res.status(result.status).json(result.body);
      } catch (err) {
        return next(err);
      }
    }
  };
}

module.exports = { createDecideController };
