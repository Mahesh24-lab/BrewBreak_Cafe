function errorHandler(err, _req, res, _next) {
  console.error('[API Error]', err);

  if (err.code === 'LIMIT_FILE_SIZE') {
    return res.status(400).json({ error: 'Uploaded image exceeds the 5MB limit.' });
  }
  if (err.code === '23505') {
    return res.status(409).json({ error: 'A duplicate record already exists.' });
  }
  if (err.code === '22P02') {
    return res.status(400).json({ error: 'Invalid identifier format provided.' });
  }

  const status = err.statusCode || 500;
  return res.status(status).json({
    error: err.message || 'An unexpected server error occurred.',
  });
}

module.exports = { errorHandler };
