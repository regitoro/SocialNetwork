const crypto = require('crypto');
const { HttpError } = require('./errors');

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

// --- Identidad: nombre de usuario (generado del correo) y nombre completo ---

// El username ya NO lo escribe el usuario: es la parte del correo antes de la @, en minúsculas.
// Solo a-z, 0-9, punto, guion y guion bajo; sin empezar ni terminar con punto; de 3 a 100 caracteres y sin los
// nombres reservados (chocarían con /users/me y /users/search).
const USERNAME_REGEX = /^[a-z0-9_-](?:[a-z0-9._-]*[a-z0-9_-])?$/;
const MIN_USERNAME = 3;
const MAX_USERNAME = 100;
const RESERVED_USERNAMES = Object.freeze(['me', 'search']);
const EMAIL_NOT_USABLE_MESSAGE = 'Este correo no se puede usar para crear una cuenta';

// ÚNICA regla del username: 'Regi123@uvaq.edu.mx' → 'regi123'. Si la parte antes de la @ tiene otros caracteres
// (ej. '+'), es muy corta o larga, o es un nombre reservado → 400 EMAIL_NOT_USABLE_MESSAGE.
// No revisa si ya existe: si otro dominio permitido tiene el mismo nombre, auth.service agrega un sufijo (-2, -3...).
// El frontend tiene la misma regla en utils/username.js (para la vista previa "Tu usuario será @regi123").
function usernameFromEmail(email) {
  const normalized = normalizeEmail(email);
  const local = normalized.slice(0, normalized.lastIndexOf('@'));
  const valid =
    USERNAME_REGEX.test(local) &&
    local.length >= MIN_USERNAME &&
    local.length <= MAX_USERNAME &&
    !RESERVED_USERNAMES.includes(local);
  if (!valid) throw new HttpError(400, EMAIL_NOT_USABLE_MESSAGE);
  return local;
}

// Nombre completo: es el nombre principal en toda la app. Lo escribe el usuario al registrarse (o el Administrador
// al crear la cuenta) y solo un Administrador lo corrige. trim + espacios dobles → uno; de 3 a 150 caracteres;
// solo letras (con acentos y ñ), espacios, apóstrofes y guiones.
const MIN_FULL_NAME = 3;
const MAX_FULL_NAME = 150;
const FULL_NAME_REGEX = /^[\p{L}\p{M}][\p{L}\p{M} '’-]*$/u;
const FULL_NAME_MESSAGE = 'Escribe tu nombre completo usando solo letras';

// ÚNICA regla del nombre completo → el nombre limpio, o 400
function readFullName(value) {
  const name = typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : '';
  if (!name) throw new HttpError(400, 'El nombre completo es obligatorio');
  if (!FULL_NAME_REGEX.test(name)) throw new HttpError(400, FULL_NAME_MESSAGE);
  if (name.length < MIN_FULL_NAME || name.length > MAX_FULL_NAME) {
    throw new HttpError(400, `El nombre completo debe tener entre ${MIN_FULL_NAME} y ${MAX_FULL_NAME} caracteres`);
  }
  return name;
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
  MIN_USERNAME,
  MAX_USERNAME,
  RESERVED_USERNAMES,
  EMAIL_NOT_USABLE_MESSAGE,
  usernameFromEmail,
  MIN_FULL_NAME,
  MAX_FULL_NAME,
  FULL_NAME_MESSAGE,
  readFullName,
};
