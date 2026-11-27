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

// Registro: máximo 5 cuentas por hora desde la misma IP (contra programas que crean cuentas falsas en masa;
// cada registro avisa a los administradores). Cuenta todas las peticiones, también las que fallan.
const REGISTER_LIMIT = Object.freeze({
  max: 5,
  windowMs: 60 * 60 * 1000,
  message: 'Se crearon demasiadas cuentas desde esta conexión. Intenta de nuevo en una hora',
});

// Login: máximo 10 intentos FALLIDOS (contraseña incorrecta → 401) cada 15 minutos por IP y correo.
// Entrar bien no gasta intentos. Al pasarse → 429 aunque la contraseña ya sea la correcta.
const LOGIN_LIMIT = Object.freeze({
  max: 10,
  windowMs: 15 * 60 * 1000,
  message: 'Demasiados intentos fallidos. Espera 15 minutos e intenta de nuevo',
  keyOf: (req) => String(req.body?.email ?? '').trim().toLowerCase(),
  countOnly: (res) => res.statusCode === 401,
});

// Respuesta ÚNICA de forgot-password: igual exista o no el correo (no revela quién está registrado)
const FORGOT_PASSWORD_MESSAGE = 'Si el correo está registrado, te enviamos un enlace para recuperar tu contraseña';

// Mensajes de login y authenticate (el frontend muestra cada uno tal cual)
const AUTH_MESSAGES = Object.freeze({
  PENDING: 'Tu cuenta está pendiente de aprobación por un administrador',
  SUSPENDED: 'Cuenta suspendida',
  MUST_CHANGE_PASSWORD: 'Debes cambiar tu contraseña temporal antes de continuar',
  SESSION_EXPIRED: 'Tu sesión se cerró porque cambió la contraseña. Inicia sesión de nuevo',
});

// --- Correos institucionales ---
// Solo se crean cuentas con un correo de los dominios de ALLOWED_EMAIL_DOMAINS (.env, separados por comas). Se suma a
// la aprobación del Administrador: el dominio filtra la entrada y el Administrador confirma que la persona sí es de
// la institución (sin correos reales no se puede comprobar que el correo sea de quien se registra).
// Si la variable no existe se usa el dominio de la institución; si existe pero está vacía, no se acepta ninguno.
const DEFAULT_ALLOWED_EMAIL_DOMAINS = 'uvaq.edu.mx';

// "uvaq.edu.mx, @Otra.edu.mx" → ['uvaq.edu.mx', 'otra.edu.mx']
function parseEmailDomains(value) {
  return String(value)
    .split(',')
    .map((domain) => domain.trim().toLowerCase().replace(/^@/, ''))
    .filter(Boolean);
}

// Se lee en cada llamada (es barato) para no depender del orden en que se carga dotenv
function getAllowedEmailDomains() {
  return parseEmailDomains(process.env.ALLOWED_EMAIL_DOMAINS ?? DEFAULT_ALLOWED_EMAIL_DOMAINS);
}

// Forma única en que se guarda y se compara un email: sin espacios alrededor y en minúsculas
function normalizeEmail(email) {
  return typeof email === 'string' ? email.trim().toLowerCase() : '';
}

// ÚNICA regla de "¿este correo puede tener una cuenta?". Compara EXACTAMENTE lo que va después de la última @ con la
// lista: x@uvaq.edu.mx.otro.com, x@fakeuvaq.edu.mx y x@sub.uvaq.edu.mx no pasan (salvo que ese dominio esté en la
// lista). La usan el registro, "Crear usuario" del panel y el seed; un futuro "cambiar email" también debe usarla.
// domains (opcional): para las pruebas; por defecto, los de ALLOWED_EMAIL_DOMAINS.
function isAllowedEmail(email, domains = getAllowedEmailDomains()) {
  const normalized = normalizeEmail(email);
  const at = normalized.lastIndexOf('@');
  if (at < 1) return false;
  return domains.includes(normalized.slice(at + 1));
}

// "Solo se permiten correos institucionales (@uvaq.edu.mx)" con los dominios de la configuración
function emailDomainsMessage(domains = getAllowedEmailDomains()) {
  return `Solo se permiten correos institucionales (${domains.map((domain) => `@${domain}`).join(', ')})`;
}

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
  LOGIN_LIMIT,
  REGISTER_LIMIT,
  FORGOT_PASSWORD_MESSAGE,
  AUTH_MESSAGES,
  generateTempPassword,
  generateResetToken,
  hashToken,
  parseEmailDomains,
  getAllowedEmailDomains,
  normalizeEmail,
  isAllowedEmail,
  emailDomainsMessage,
};
