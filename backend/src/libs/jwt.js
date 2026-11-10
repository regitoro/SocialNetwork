const jwt = require('jsonwebtoken');

// payload: { id, role }. No metas datos sensibles: el token se puede decodificar.
function signToken(payload) {
  return jwt.sign(payload, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRES_IN || '1d',
  });
}

// Devuelve el payload o lanza un error si el token es inválido o expiró.
function verifyToken(token) {
  return jwt.verify(token, process.env.JWT_SECRET);
}

module.exports = { signToken, verifyToken };

//signToken crea el token y verifyToken lo valida.