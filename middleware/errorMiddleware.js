function errorHandler(err, req, res, next) {
  // If a response has started, let Express finish handling the error.
  if (res.headersSent) {
    return next(err);
  }

  const statusCode = err.status >= 400 && err.status < 500 ? err.status : 500;
  console.error(err);
  res.status(statusCode).json({
    error: statusCode < 500 ? err.message : 'Internal server error',
  });
}

export default errorHandler;
