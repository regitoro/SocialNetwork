const helmet = require('helmet');
const { rateLimit: expressRateLimit } = require('express-rate-limit');
const { isProduction } = require('./env');

// Cabeceras de seguridad y límites generales. server.js los aplica una sola vez.

// Origen (https://host:puerto) de una URL del .env, o null si no es válida
function originOf(url) {
  try {
    return new URL(url).origin;
  } catch {
    return null;
  }
}

// helmet: cabeceras de seguridad (HSTS, nosniff, X-Frame-Options...) y la política de contenido (CSP), que le dice
// al navegador de dónde puede cargar cada cosa la página que sirve Express (el frontend compilado):
// - imágenes: el mismo origen (/uploads), data: y blob: (la vista previa de las fotos elegidas antes de subirlas);
// - conexiones: la API y el socket del mismo origen (http/https y ws/wss);
// - estilos y fuentes: los propios y Google Fonts (index.html); 'unsafe-inline' en estilos porque framer-motion,
//   FullCalendar y React ponen atributos style.
function securityHeaders() {
  const publicOrigin = originOf(process.env.PUBLIC_URL);
  const socketOrigin = publicOrigin ? publicOrigin.replace(/^http/, 'ws') : null; // https → wss, http → ws
  const extra = (...items) => items.filter(Boolean);
  const isHttps = publicOrigin?.startsWith('https:');

  return helmet({
    contentSecurityPolicy: {
      useDefaults: true,
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
        fontSrc: ["'self'", 'https://fonts.gstatic.com', 'data:'],
        imgSrc: ["'self'", 'data:', 'blob:', ...extra(publicOrigin)],
        connectSrc: ["'self'", ...extra(publicOrigin, socketOrigin)],
        objectSrc: ["'none'"],
        frameAncestors: ["'self'"],
        // Solo con HTTPS: en http://localhost:4000 (pruebas) obligaría al navegador a pedir todo por https
        upgradeInsecureRequests: isHttps ? [] : null,
      },
    },
    // 'same-site' y no 'same-origin': en desarrollo el frontend (localhost:5173) carga las imágenes de localhost:3000
    crossOriginResourcePolicy: { policy: 'same-site' },
  });
}

// Límite GENERAL para todo /api/auth en producción: 100 peticiones cada 15 minutos por IP.
// Es una red de seguridad (por ejemplo, para /reset-password/:token); los límites finos del login, el registro y
// "olvidé mi contraseña" siguen en libs/rateLimit.js. En desarrollo no se aplica (las pruebas hacen muchas peticiones).
const AUTH_GENERAL_LIMIT = { windowMs: 15 * 60 * 1000, max: 100 };

function authRateLimit() {
  if (!isProduction()) return (req, res, next) => next();
  return expressRateLimit({
    windowMs: AUTH_GENERAL_LIMIT.windowMs,
    limit: AUTH_GENERAL_LIMIT.max,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: { message: 'Demasiadas peticiones. Espera unos minutos e intenta de nuevo' },
  });
}

module.exports = { securityHeaders, authRateLimit, AUTH_GENERAL_LIMIT };
