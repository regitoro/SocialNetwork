const dotenv = require('dotenv');
dotenv.config({ quiet: true }); // primero, para que todo lo demás ya vea process.env

const http = require('http');
const express = require('express');
const cors = require('cors');
const sequelize = require('./src/libs/sequelize');
const apiRouter = require('./src/router');
const { errorHandler } = require('./src/libs/errors');
const storage = require('./src/libs/storage');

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

// Servidor HTTP explícito: más adelante Socket.IO se conectará a este mismo servidor
const server = http.createServer(app);

const PORT = process.env.PORT || 3001;

async function start() {
  try {
    await sequelize.authenticate();
    console.log('Conexión a la base de datos establecida.');

    await sequelize.sync(); // crea las tablas que falten (sin borrar datos)

    server.listen(PORT, () => {
      console.log(`Servidor corriendo en http://localhost:${PORT}`);
    });
  } catch (error) {
    console.error('No se pudo iniciar el servidor:', error.message);
    process.exit(1);
  }
}

start();
