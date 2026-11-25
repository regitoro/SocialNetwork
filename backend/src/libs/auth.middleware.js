const { verifyToken } = require('./jwt');
const { HttpError, asyncHandler } = require('./errors');
const authService = require('../service/auth.service');

// Exige un token válido de una cuenta activa y aprobada, emitido después del último cambio de contraseña.
// Si todo está bien deja el usuario en req.user. Quien tiene una contraseña temporal (must_change_password)
// recibe 403 en todo menos en las rutas que usan authenticateAllowingPasswordChange.
// (Las reglas viven en authService.getActiveUser; el socket usa la misma función.)
function createAuthenticate({ allowPasswordChange }) {
  return asyncHandler(async (req, res, next) => {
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

    // Se consulta la BD para tomar el rol actual y rechazar cuentas suspendidas, pendientes o borradas
    req.user = await authService.getActiveUser(payload, { allowPasswordChange });
    next();
  });
}

const authenticate = createAuthenticate({ allowPasswordChange: false });
// Solo para GET /auth/me y POST /auth/change-password: también deja pasar a quien debe cambiar su contraseña
const authenticateAllowingPasswordChange = createAuthenticate({ allowPasswordChange: true });

// Uso: router.get('/admin', authenticate, authorize(ROLES.ADMINISTRADOR), handler)
function authorize(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user || !allowedRoles.includes(req.user.role)) {
      return next(new HttpError(403, 'No tienes permiso para realizar esta acción'));
    }
    next();
  };
}

module.exports = { authenticate, authenticateAllowingPasswordChange, authorize };
