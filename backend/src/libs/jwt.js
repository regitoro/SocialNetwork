const jwt = require('jsonwebtoken');

// payload: { id, role }. No metas datos sensibles: el token se puede decodificar.
// iat con milisegundos (Date.now() / 1000, un número con decimales; el estándar JWT lo permite): authenticate
// rechaza los tokens con iat ANTERIOR a password_changed_at, y con segundos enteros un token emitido en el mismo
// segundo que el cambio de contraseña no se podría distinguir.
function signToken(payload) {
  return jwt.sign({ ...payload, iat: Date.now() / 1000 }, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRES_IN || '1d',
  });
}

// Devuelve el payload o lanza un error si el token es inválido o expiró.
function verifyToken(token) {
  return jwt.verify(token, process.env.JWT_SECRET);
}

module.exports = { signToken, verifyToken };

//signToken crea el token y verifyToken lo valida.