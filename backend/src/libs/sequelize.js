require('./env'); // carga backend/.env (esté donde esté la terminal)
const { Sequelize } = require('sequelize');
const { setupModels } = require('../models');

const sequelize = new Sequelize(
  process.env.DB_NAME,
  process.env.DB_USER,
  process.env.DB_PASSWORD,
  {
    host: process.env.DB_HOST,
    port: process.env.DB_PORT,
    dialect: 'postgres',
    logging: false,
    define: {
      underscored: true, // columnas en snake_case: created_at, role_id...
      timestamps: true,  // agrega created_at y updated_at
    },
  }
);

// Registra todos los modelos y sus asociaciones en esta conexión.
// La sincronización (sync) se hace en server.js, después de autenticar.
setupModels(sequelize);

module.exports = sequelize;
