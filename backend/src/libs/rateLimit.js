const { HttpError } = require('./errors');

// Límite de peticiones en MEMORIA (sin dependencias): cuenta las peticiones de cada IP en una ventana de tiempo
// y responde 429 al pasarse. Uso: router.post('/forgot-password', rateLimit({ max: 5, windowMs: 15 * 60 * 1000 }), ...)
// - Al desplegar detrás de un proxy (Render, Railway) hay que activar app.set('trust proxy', 1) para que req.ip sea
//   la IP real del cliente y no la del proxy.
// - En memoria: si el servidor se reinicia, los contadores empiezan de cero (suficiente para este proyecto).
// - Solo en NODE_ENV=development, la cabecera X-Test-Rate-Key reemplaza a la IP: así los scripts de prueba usan
//   un contador propio en cada corrida y no se bloquean entre sí. En producción se ignora.
function rateLimit({ max, windowMs, message = 'Demasiados intentos. Intenta de nuevo más tarde' }) {
  const hits = new Map(); // clave → { count, resetAt }

  return (req, res, next) => {
    const now = Date.now();
    // Limpieza ocasional de las ventanas vencidas (para que el Map no crezca sin límite)
    if (hits.size > 1000) {
      for (const [key, entry] of hits) if (entry.resetAt <= now) hits.delete(key);
    }

    const testKey = process.env.NODE_ENV === 'development' ? req.get('X-Test-Rate-Key') : null;
    const key = testKey ? `test:${testKey}` : req.ip;
    const entry = hits.get(key);
    if (!entry || entry.resetAt <= now) {
      hits.set(key, { count: 1, resetAt: now + windowMs });
      return next();
    }
    entry.count += 1;
    if (entry.count > max) {
      res.set('Retry-After', String(Math.ceil((entry.resetAt - now) / 1000)));
      return next(new HttpError(429, message));
    }
    next();
  };
}

module.exports = { rateLimit };
