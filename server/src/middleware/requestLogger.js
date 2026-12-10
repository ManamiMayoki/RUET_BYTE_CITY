function createRequestLogger(logLevel = 'info') {
  return function requestLogger(req, res, next) {
    if (logLevel === 'silent') return next();
    const start = Date.now();
    res.on('finish', () => {
      if (logLevel === 'error' && res.statusCode < 500) return;
      const ms = Date.now() - start;
      const sessionId = req.body && typeof req.body === 'object' ? req.body.session_id : undefined;
      const seq = req.body && typeof req.body === 'object' ? req.body.seq : undefined;
      const suffix = sessionId ? ` [session=${sessionId}${seq !== undefined ? ` seq=${seq}` : ''}]` : '';
      console.log(`[${new Date().toISOString()}] ${req.method} ${req.originalUrl} -> ${res.statusCode} (${ms}ms)${suffix}`);
    });
    next();
  };
}

module.exports = { createRequestLogger };
