const fs = require('fs');
const path = require('path');
const express = require('express');
const { envFlag } = require('./env');

// Sirve el frontend compilado (frontend/dist) desde el mismo Express que la API, solo con SERVE_FRONTEND=true.
// Así en el servidor hay UN solo proceso y UN solo puerto: /api (API), /socket.io (tiempo real), /uploads
// (imágenes) y todo lo demás es la aplicación de React.

const BACKEND_DIR = path.join(__dirname, '..', '..');
const DEFAULT_DIST = path.join(BACKEND_DIR, '..', 'frontend', 'dist');

// Rutas que NUNCA devuelven index.html: si no existen, deben dar 404 (la API responde su 404 en JSON).
const RESERVED_PREFIXES = ['/api', '/socket.io', '/uploads'];

const isReserved = (urlPath) => RESERVED_PREFIXES.some((prefix) => urlPath === prefix || urlPath.startsWith(`${prefix}/`));

// FRONTEND_DIST_PATH: absoluta, o relativa a la carpeta backend/ (ej. ../frontend/dist)
function distPath() {
  const configured = (process.env.FRONTEND_DIST_PATH || '').trim();
  if (!configured) return DEFAULT_DIST;
  return path.isAbsolute(configured) ? configured : path.resolve(BACKEND_DIR, configured);
}

const shouldServeFrontend = () => envFlag('SERVE_FRONTEND');

// Caché:
// - assets/: Vite les pone un hash en el nombre (index-3f9a1c.js); si el contenido cambia, cambia el nombre → 1 año.
// - index.html: sin caché (no-cache = el navegador pregunta siempre), para que tras un deploy se cargue la versión nueva.
// - lo demás de public/ (logo, foto del login): 1 día.
function setCacheHeaders(res, filePath) {
  const relative = path.relative(distPath(), filePath).split(path.sep);
  if (relative[0] === 'assets') {
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
  } else if (path.basename(filePath) === 'index.html') {
    res.setHeader('Cache-Control', 'no-cache');
  } else {
    res.setHeader('Cache-Control', 'public, max-age=86400');
  }
}

// Registra el frontend en la app. Va DESPUÉS de las rutas de la API y ANTES del errorHandler (server.js).
function serveFrontend(app) {
  const dist = distPath();
  const indexFile = path.join(dist, 'index.html');
  if (!fs.existsSync(indexFile)) {
    throw new Error(`SERVE_FRONTEND=true pero no existe ${indexFile}. Compila el frontend con: npm run build (en la raíz del proyecto)`);
  }

  app.use(express.static(dist, { index: 'index.html', setHeaders: setCacheHeaders }));

  // Fallback de la SPA: /feed, /u/regi, /equipos/3... no son archivos; React Router decide qué mostrar.
  // Solo GET/HEAD de navegación y nunca para /api, /socket.io ni /uploads.
  app.use((req, res, next) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') return next();
    if (isReserved(req.path)) return next();
    // Un archivo que no existe (ej. /assets/viejo-123.js de un deploy anterior) → 404, no index.html
    if (req.path.startsWith('/assets/')) return next();
    res.setHeader('Cache-Control', 'no-cache');
    res.sendFile(indexFile);
  });

  console.log(`Frontend servido desde ${dist}`);
}

module.exports = { serveFrontend, shouldServeFrontend, distPath, isReserved, RESERVED_PREFIXES };
