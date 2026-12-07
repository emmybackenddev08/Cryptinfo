function errorHandler(err, req, res, next) {
  // If a response has started, let Express finish handling the error.
  if (res.headersSent) {
    return next(err);
  }

  const statusCode = err.status >= 400 && err.status < 600 ? err.status : 500;
  // Do not log the full error object: upstream request configs can contain API keys.
  if (statusCode >= 500) {
    console.error('Request error:', err.name, `status=${statusCode}`);
  }
  res.status(statusCode).json({
    error: err.publicMessage || (statusCode < 500 ? err.message : 'Internal server error'),
  });
}

export default errorHandler;
