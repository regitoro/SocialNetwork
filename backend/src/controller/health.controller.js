const healthService = require('../service/health.service');
const { asyncHandler } = require('../libs/errors');

// GET /api/health (pública, sin sesión): 200 { status: 'ok' } si la API y la base de datos responden;
// 503 { status: 'error', message } si la base de datos no. Sirve para revisar el servidor con curl o un monitor.
const getHealth = asyncHandler(async (req, res) => {
  res.set('Cache-Control', 'no-store');
  if (await healthService.isDatabaseUp()) {
    return res.json({ status: 'ok' });
  }
  return res.status(503).json({ status: 'error', message: 'La base de datos no responde' });
});

module.exports = { getHealth };
