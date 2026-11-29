// Primero: carga backend/.env y, en producción, revisa que no falte ninguna variable obligatoria
const { assertProductionEnv, isProduction } = require('./src/libs/env');
assertProductionEnv();

const http = require('http');
const express = require('express');
const cors = require('cors');
const sequelize = require('./src/libs/sequelize');
const apiRouter = require('./src/router');
const { errorHandler } = require('./src/libs/errors');
const storage = require('./src/libs/storage');
const { initSocket } = require('./src/libs/socket');
const { ensureExtensions } = require('./src/libs/seed');
const { securityHeaders } = require('./src/libs/security');
const { serveFrontend, shouldServeFrontend } = require('./src/libs/frontend');

const app = express();

// Detrás de Tailscale Funnel (u otro proxy) la conexión llega desde el proxy: con esto req.ip es la IP real del
// cliente (la lee de X-Forwarded-For) y los límites de peticiones cuentan a cada persona por separado.
// 1 = confiar solo en el proxy inmediato.
app.set('trust proxy', 1);

app.use(securityHeaders()); // helmet: cabeceras de seguridad y política de contenido (libs/security.js)
app.use(cors({ origin: process.env.CORS_ORIGIN })); // en desarrollo, solo el frontend de Vite llama a la API
app.use(express.json()); // permite leer el JSON del body

// Imágenes subidas (posts, avatar...): GET /uploads/<archivo>.webp
app.use(storage.PUBLIC_PATH, storage.serveUploads());

app.use('/api', apiRouter); // incluye su propio 404 en JSON para las rutas /api que no existen

// En producción (SERVE_FRONTEND=true) Express también sirve el frontend compilado: después de la API y antes del
// errorHandler. Sin él (desarrollo), la raíz solo responde un texto y el frontend lo sirve Vite en el 5173.
if (shouldServeFrontend()) {
  try {
    serveFrontend(app);
  } catch (error) {
    console.error(`No se pudo iniciar el servidor: ${error.message}`);
    process.exit(1);
  }
} else {
  app.get('/', (req, res) => {
    res.send('esta es la api por defecto');
  });
}

// Siempre al final: atrapa todos los errores y responde { message }
app.use(errorHandler);

// Servidor HTTP explícito: la API, Socket.IO (/socket.io) y el frontend comparten el mismo servidor y puerto
const server = http.createServer(app);
initSocket(server); // notificaciones y chat en tiempo real

const PORT = process.env.PORT || 3001;

async function start() {
  try {
    await sequelize.authenticate();
    console.log('Conexión a la base de datos establecida.');

    // Crea las tablas que falten (sin borrar datos). NO modifica tablas existentes.
    // No se usa sync({ alter: true }) ni siquiera en desarrollo: con Sequelize 6 genera SQL inválido en
    // columnas con defaultValue + references (users.role_id, posts.level_id) y duplica las restricciones
    // UNIQUE en cada arranque.
    // TODO: reemplazar sync() por migraciones (sequelize-cli o umzug) cuando el proyecto lo necesite.
    await sequelize.sync();
    // unaccent (búsqueda sin acentos): si falta y no hay permiso para crearla, el error dice el comando exacto
    await ensureExtensions();

    server.listen(PORT, () => {
      console.log(`Servidor corriendo en http://localhost:${PORT} (${process.env.NODE_ENV || 'sin NODE_ENV'})`);
      if (isProduction() && !shouldServeFrontend()) {
        console.warn('Aviso: NODE_ENV=production sin SERVE_FRONTEND=true; el frontend no se está sirviendo.');
      }
    });
  } catch (error) {
    console.error('No se pudo iniciar el servidor:', error.message);
    process.exit(1);
  }
}

start();
