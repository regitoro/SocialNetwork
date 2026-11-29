const sequelize = require('../libs/sequelize');

// Prueba rápida de la base de datos para GET /api/health: un SELECT 1 con tiempo límite.
const DB_CHECK_TIMEOUT_MS = 3000;

// Devuelve true si la base de datos respondió a tiempo; nunca lanza.
async function isDatabaseUp() {
  let timer;
  const timeout = new Promise((resolve) => {
    timer = setTimeout(() => resolve(false), DB_CHECK_TIMEOUT_MS);
  });
  const query = sequelize
    .query('SELECT 1')
    .then(() => true)
    .catch(() => false);
  try {
    return await Promise.race([query, timeout]);
  } finally {
    clearTimeout(timer);
  }
}

module.exports = { isDatabaseUp };
