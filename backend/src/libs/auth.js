const crypto = require('crypto');

// Constantes y utilidades de cuentas y contraseñas (aprobación, contraseñas temporales y recuperación).
// El frontend tiene los límites que necesita en src/constants/auth.js.

const MIN_PASSWORD = 8;
const SALT_ROUNDS = 10;

// Contraseña temporal (la genera un Administrador al crear un usuario o restablecer su contraseña)
const TEMP_PASSWORD_LENGTH = 12;
// Sin caracteres que se confunden al copiarla a mano (0/O, 1/l/I)
const TEMP_PASSWORD_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%&*?';

// Recuperar contraseña: el enlace vence en 1 hora; máximo 5 solicitudes cada 15 minutos por IP
const RESET_TOKEN_BYTES = 32;
const RESET_TOKEN_TTL_MS = 60 * 60 * 1000;
const FORGOT_PASSWORD_LIMIT = Object.freeze({ max: 5, windowMs: 15 * 60 * 1000 });

// Respuesta ÚNICA de forgot-password: igual exista o no el correo (no revela quién está registrado)
const FORGOT_PASSWORD_MESSAGE = 'Si el correo está registrado, te enviamos un enlace para recuperar tu contraseña';

// Mensajes de login y authenticate (el frontend muestra cada uno tal cual)
const AUTH_MESSAGES = Object.freeze({
  PENDING: 'Tu cuenta está pendiente de aprobación por un administrador',
  SUSPENDED: 'Cuenta suspendida',
  MUST_CHANGE_PASSWORD: 'Debes cambiar tu contraseña temporal antes de continuar',
  SESSION_EXPIRED: 'Tu sesión se cerró porque cambió la contraseña. Inicia sesión de nuevo',
});

// Contraseña temporal aleatoria con crypto.randomInt (seguro; Math.random no lo es)
function generateTempPassword(length = TEMP_PASSWORD_LENGTH) {
  let password = '';
  for (let i = 0; i < length; i++) {
    password += TEMP_PASSWORD_ALPHABET[crypto.randomInt(TEMP_PASSWORD_ALPHABET.length)];
  }
  return password;
}

// Token del enlace de recuperación (64 caracteres hex). En la BD solo se guarda hashToken(token).
const generateResetToken = () => crypto.randomBytes(RESET_TOKEN_BYTES).toString('hex');
const hashToken = (token) => crypto.createHash('sha256').update(String(token)).digest('hex');

module.exports = {
  MIN_PASSWORD,
  SALT_ROUNDS,
  TEMP_PASSWORD_LENGTH,
  RESET_TOKEN_TTL_MS,
  FORGOT_PASSWORD_LIMIT,
  FORGOT_PASSWORD_MESSAGE,
  AUTH_MESSAGES,
  generateTempPassword,
  generateResetToken,
  hashToken,
};
