const multer = require('multer');
const { HttpError } = require('./errors');

// Recepción de imágenes (multipart/form-data). Reutilizable: posts, avatar, Marketplace...
// Los archivos quedan en memoria (req.files[i].buffer); quien los guarda es libs/storage.js.

const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
// Respaldo: el frontend comprime cada imagen (máximo 1600 px) antes de subirla, así que casi siempre llegan
// muy por debajo. Este límite es para las que lleguen sin comprimir (p. ej. si el navegador no pudo leerlas).
const MAX_IMAGE_SIZE_MB = 15;
const MAX_IMAGE_SIZE = MAX_IMAGE_SIZE_MB * 1024 * 1024; // bytes

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_IMAGE_SIZE },
  // Primer filtro por el tipo que declara el navegador. No basta (se puede falsificar):
  // storage.saveImage vuelve a revisar el contenido real con sharp.
  fileFilter(req, file, callback) {
    if (ALLOWED_IMAGE_TYPES.includes(file.mimetype)) return callback(null, true);
    callback(new HttpError(400, `"${file.originalname}" no es una imagen válida. Solo se permiten JPEG, PNG o WEBP`));
  },
});

// Traduce los errores de multer a HttpError 400 con mensajes en español
function toHttpError(error, fieldName, maxCount) {
  if (error instanceof HttpError) return error;
  if (error instanceof multer.MulterError) {
    switch (error.code) {
      case 'LIMIT_FILE_SIZE':
        return new HttpError(400, `Cada imagen debe pesar máximo ${MAX_IMAGE_SIZE_MB} MB`);
      case 'LIMIT_UNEXPECTED_FILE':
        // multer usa este código tanto si sobran archivos como si el campo tiene otro nombre
        if (error.field !== fieldName) {
          return new HttpError(400, `Las imágenes deben enviarse en el campo "${fieldName}"`);
        }
        return new HttpError(
          400,
          maxCount === 1 ? 'Solo puedes subir una imagen' : `Puedes subir máximo ${maxCount} imágenes`
        );
      default:
        return new HttpError(400, 'No se pudieron recibir los archivos');
    }
  }
  return error;
}

// Middleware: hasta maxCount imágenes en el campo fieldName → req.files (siempre un arreglo)
// Uso: router.post('/', uploadImages('images', 4), controller.create)
function uploadImages(fieldName, maxCount) {
  const receive = upload.array(fieldName, maxCount);
  return (req, res, next) => {
    receive(req, res, (error) => {
      if (error) return next(toHttpError(error, fieldName, maxCount));
      req.files = req.files || [];
      next();
    });
  };
}

module.exports = { uploadImages, ALLOWED_IMAGE_TYPES, MAX_IMAGE_SIZE };
