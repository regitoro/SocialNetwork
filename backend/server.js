const dotenv = require('dotenv');
dotenv.config({ quiet: true }); // primero, para que todo lo demás ya vea process.env

const http = require('http');
const express = require('express');
const cors = require('cors');
const sequelize = require('./src/libs/sequelize');
const apiRouter = require('./src/router');
const { errorHandler } = require('./src/libs/errors');
const storage = require('./src/libs/storage');
const { initSocket } = require('./src/libs/socket');
const { ensureExtensions } = require('./src/libs/seed');

const app = express();

app.use(cors({ origin: process.env.CORS_ORIGIN })); // solo el frontend puede llamar a la API
app.use(express.json()); // permite leer el JSON del body

app.get('/', (req, res) => {
  res.send('esta es la api por defecto');
});

// Imágenes subidas (posts, avatar...): GET /uploads/<archivo>.webp
app.use(storage.PUBLIC_PATH, storage.serveUploads());

app.use('/api', apiRouter);

// Siempre al final: atrapa todos los errores y responde { message }
app.use(errorHandler);

// Servidor HTTP explícito: la API y Socket.IO comparten el mismo servidor (y el mismo puerto)
const server = http.createServer(app);
initSocket(server); // notificaciones en tiempo real (y el chat más adelante)

const PORT = process.env.PORT || 3001;

async function start() {
  try {
    await sequelize.authenticate();
    console.log('Conexión a la base de datos establecida.');

    // Crea las tablas que falten (sin borrar datos). NO modifica tablas existentes.
    // No se usa sync({ alter: true }) ni siquiera en desarrollo: con Sequelize 6 genera SQL inválido en
    // columnas con defaultValue + references (users.role_id, posts.level_id) y duplica las restricciones
    // UNIQUE en cada arranque.
    // TODO: antes de desplegar, reemplazar sync() por migraciones (sequelize-cli o umzug) y convertir en
    // migraciones los cambios hechos a mano: profiles.is_private y la FK profiles.avatar_id → images.
    await sequelize.sync();
    // En desarrollo se activa unaccent (búsqueda sin acentos); en producción irá en la migración inicial
    if (process.env.NODE_ENV === 'development') await ensureExtensions();

    server.listen(PORT, () => {
      console.log(`Servidor corriendo en http://localhost:${PORT} (${process.env.NODE_ENV || 'sin NODE_ENV'})`);
    });
  } catch (error) {
    console.error('No se pudo iniciar el servidor:', error.message);
    process.exit(1);
  }
}

start();
