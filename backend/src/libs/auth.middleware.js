const { verifyToken } = require('./jwt');
const { HttpError, asyncHandler } = require('./errors');
const authService = require('../service/auth.service');

// Exige un token válido. Si todo está bien deja el usuario en req.user.
const authenticate = asyncHandler(async (req, res, next) => {
  const header = req.headers.authorization || '';
  const [scheme, token] = header.split(' ');

  if (scheme !== 'Bearer' || !token) {
    throw new HttpError(401, 'No se proporcionó un token de autenticación');
  }

  let payload;
  try {
    payload = verifyToken(token);
  } catch {
    throw new HttpError(401, 'Token inválido o expirado');
  }

  // Se consulta la BD para tomar el rol actual y rechazar cuentas suspendidas o borradas
  req.user = await authService.getActiveUser(payload.id);
  next();
});

// Uso: router.get('/admin', authenticate, authorize(ROLES.ADMINISTRADOR), handler)
function authorize(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user || !allowedRoles.includes(req.user.role)) {
      return next(new HttpError(403, 'No tienes permiso para realizar esta acción'));
    }
    next();
  };
}

module.exports = { authenticate, authorize };
