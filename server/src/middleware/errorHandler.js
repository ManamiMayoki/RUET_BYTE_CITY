function notFoundHandler(req, res) {
  res.status(404).json({
    error: 'NOT_FOUND',
    message: `Route ${req.method} ${req.originalUrl} not found`
  });
}

function errorHandler(err, req, res, _next) {
  // Handle malformed JSON from express.json body-parser
  if (err && (err.type === 'entity.parse.failed' || (err instanceof SyntaxError && err.status === 400))) {
    if (req.path === '/decide') {
      return res.status(400).json({ error: 'MALFORMED_JSON' });
    }
    return res.status(400).json({
      error: 'MALFORMED_JSON',
      message: 'Request body must be valid JSON'
    });
  }

  const status = err && typeof err.status === 'number' ? err.status : 500;
  const code = (err && err.code) || (status === 400 ? 'BAD_REQUEST' : 'INTERNAL_ERROR');

  if (status >= 500) {
    console.error('[ErrorHandler]', err);
  }

  return res.status(status).json({
    error: code,
    message: err && err.message ? err.message : 'Unexpected server error'
  });
}

module.exports = {
  notFoundHandler,
  errorHandler
};
