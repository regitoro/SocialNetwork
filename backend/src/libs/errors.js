const { UniqueConstraintError } = require('sequelize');

// Error con código HTTP. Los services lo lanzan: throw new HttpError(404, 'No encontrado')
class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.name = 'HttpError';
    this.status = status;
  }
}

// Envuelve un handler async y manda cualquier error a errorHandler,
// así no hay que escribir try/catch en cada controller.
const asyncHandler = (fn) => (req, res, next) =>
  Promise.resolve(fn(req, res, next)).catch(next);

// Middleware único de errores. Va registrado al final en server.js.
// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  if (err instanceof HttpError) {
    return res.status(err.status).json({ message: err.message });
  }

  // JSON mal formado en el body
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ message: 'El cuerpo de la petición no es un JSON válido' });
  }

  // Body más grande que el límite de express.json() (100 KB)
  if (err.type === 'entity.too.large') {
    return res.status(413).json({ message: 'El contenido de la petición es demasiado grande' });
  }

  // Respaldo: un unique de la BD que se escapó de las validaciones del service
  if (err instanceof UniqueConstraintError) {
    return res.status(409).json({ message: 'El registro ya existe' });
  }

  console.error(err);
  return res.status(500).json({ message: 'Error interno del servidor' });
}

// Ruta de la API que no existe → 404 en JSON (en lugar de la página HTML de Express). Va al final de /api.
function notFoundHandler(req, res, next) {
  next(new HttpError(404, 'Ruta no encontrada'));
}

module.exports = { HttpError, asyncHandler, errorHandler, notFoundHandler };
