// SOLO PARA DESARROLLO. Borra y recrea TODAS las tablas y vuelve a sembrar los datos iniciales.
// Se corre con: npm run db:reset
// Se usa cuando un paso cambia columnas de una tabla que ya existe (sync() normal no las modifica).
// BORRA TODOS LOS DATOS: usuarios (excepto el Administrador que recrea el seed), posts, imágenes...
require('./env'); // carga backend/.env (esté donde esté la terminal)

const sequelize = require('./sequelize');
const storage = require('./storage');
const { runSeed } = require('./seed');

async function reset() {
  const env = (process.env.NODE_ENV || '').trim();
  if (env !== 'development') {
    console.error(
      `db:reset se negó a correr: NODE_ENV es "${env || '(vacío)'}" y solo se permite con NODE_ENV=development.`
    );
    process.exitCode = 1;
    return;
  }

  try {
    await sequelize.authenticate();
    const { database, host } = sequelize.config;
    console.log(`Borrando y recreando todas las tablas de "${database}" en ${host}...`);
    await sequelize.sync({ force: true }); // DROP TABLE ... + CREATE TABLE de cada modelo

    // Las filas de images ya no existen: sus archivos quedarían huérfanos en uploads/
    const removed = await storage.deleteAllImages();
    console.log(`Tablas recreadas. Archivos de imágenes borrados: ${removed}.`);

    await runSeed();
  } catch (error) {
    console.error('Error en db:reset:', error.message);
    process.exitCode = 1;
  } finally {
    await sequelize.close();
  }
}

reset();
