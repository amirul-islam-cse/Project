/**
 * Shared controller error handler for PostgreSQL errors (e.g. 22P02 invalid UUID)
 * and service errors with an explicit statusCode.
 */
function handlePgError(err, res, label = 'Controller error') {
  if (err && err.code === '22P02') {
    return res.status(400).json({ error: 'Invalid ID format' });
  }
  if (err && err.statusCode) {
    return res.status(err.statusCode).json({ error: err.message });
  }
  console.error(`${label}:`, err);
  return res.status(500).json({ error: 'Internal server error' });
}

module.exports = {
  handlePgError,
};
