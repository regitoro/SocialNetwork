const authService = require('../service/auth.service');
const { HttpError, asyncHandler } = require('../libs/errors');
const { readBirthdate } = require('../libs/validators');
const {
  MIN_PASSWORD,
  FORGOT_PASSWORD_MESSAGE,
  normalizeEmail,
  isAllowedEmail,
  emailDomainsMessage,
  getAllowedEmailDomains,
} = require('../libs/auth');

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
// Chocarían con las rutas /users/me y /users/search (el perfil sería /users/:username)
const RESERVED_USERNAMES = ['me', 'search'];
// Mínimo 3: el buscador de usuarios exige al menos 2 caracteres (MIN_SEARCH_LENGTH), así que un username
// más corto nunca se podría encontrar
const MIN_USERNAME = 3;
const MAX_USERNAME = 100;
const MAX_EMAIL = 150;

// --- Validaciones reutilizables (lanzan 400 si algo está mal) ---

// Email con formato válido, ya normalizado (normalizeEmail). Login y forgot-password solo usan esta: con un
// correo de otro dominio, forgot-password responde el mismo mensaje genérico de siempre.
function readEmail(value) {
  const email = normalizeEmail(value);
  if (!EMAIL_REGEX.test(email) || email.length > MAX_EMAIL) {
    throw new HttpError(400, 'El email no es válido');
  }
  return email;
}

// Email de una cuenta NUEVA (registro y "Crear usuario" del panel): además, de un dominio institucional
function readNewAccountEmail(value) {
  const email = readEmail(value);
  if (!isAllowedEmail(email)) {
    throw new HttpError(400, emailDomainsMessage());
  }
  return email;
}

function readPassword(value, { checkLength, label = 'La contraseña' }) {
  if (typeof value !== 'string' || value.length === 0) {
    throw new HttpError(400, `${label} es obligatoria`);
  }
  if (checkLength && value.length < MIN_PASSWORD) {
    throw new HttpError(400, `${label} debe tener al menos ${MIN_PASSWORD} caracteres`);
  }
  return value;
}

function readUsername(value) {
  const username = typeof value === 'string' ? value.trim() : '';
  if (!username) {
    throw new HttpError(400, 'El nombre de usuario es obligatorio');
  }
  if (username.length < MIN_USERNAME) {
    throw new HttpError(400, `El nombre de usuario debe tener al menos ${MIN_USERNAME} caracteres`);
  }
  if (username.length > MAX_USERNAME) {
    throw new HttpError(400, `El nombre de usuario debe tener máximo ${MAX_USERNAME} caracteres`);
  }
  if (RESERVED_USERNAMES.includes(username.toLowerCase())) {
    throw new HttpError(400, 'Ese nombre de usuario no está disponible');
  }
  return username;
}

// Token del enlace de recuperación: 64 caracteres hexadecimales (cualquier otra cosa no puede ser válida)
function readResetToken(value) {
  if (typeof value !== 'string' || !/^[a-f0-9]{64}$/.test(value)) {
    throw new HttpError(400, authService.INVALID_RESET_LINK);
  }
  return value;
}

// --- Handlers ---

// POST /auth/register → 201 { pending: true } (sin token: un Administrador debe aprobar la cuenta)
const register = asyncHandler(async (req, res) => {
  const body = req.body || {};
  const result = await authService.register({
    username: readUsername(body.username),
    email: readNewAccountEmail(body.email),
    password: readPassword(body.password, { checkLength: true }),
    birthdate: readBirthdate(body.birthdate),
  });
  res.status(201).json(result);
});

const login = asyncHandler(async (req, res) => {
  const body = req.body || {};
  const result = await authService.login({
    email: readEmail(body.email),
    // En login no se revisa la longitud: solo se compara con el hash
    password: readPassword(body.password, { checkLength: false }),
  });
  res.json(result);
});

// GET /auth/config (pública) → { allowed_email_domains }: lo que el frontend necesita antes de iniciar sesión
const getConfig = (req, res) => {
  res.json({ allowed_email_domains: getAllowedEmailDomains() });
};

const me = asyncHandler(async (req, res) => {
  const user = await authService.getMe(req.user.id);
  res.json({ user });
});

// POST /auth/change-password { current_password, new_password } → { token, user } (token nuevo: las demás
// sesiones se cierran). También para cambiar la contraseña temporal.
const changePassword = asyncHandler(async (req, res) => {
  const body = req.body || {};
  const result = await authService.changePassword(req.user.id, {
    currentPassword: readPassword(body.current_password, { checkLength: false, label: 'La contraseña actual' }),
    newPassword: readPassword(body.new_password, { checkLength: true, label: 'La contraseña nueva' }),
  });
  res.json(result);
});

// POST /auth/forgot-password { email } → SIEMPRE el mismo mensaje, exista o no el correo. Nunca devuelve el
// enlace ni el token: solo quedan en la consola del servidor y en simulated_emails.
const forgotPassword = asyncHandler(async (req, res) => {
  await authService.forgotPassword(readEmail((req.body || {}).email));
  res.json({ message: FORGOT_PASSWORD_MESSAGE });
});

// GET /auth/reset-password/:token → { valid: true } o 400 "El enlace no es válido o ya expiró"
const checkResetToken = asyncHandler(async (req, res) => {
  res.json(await authService.checkResetToken(readResetToken(req.params.token)));
});

// POST /auth/reset-password/:token { new_password } → { message } (después se inicia sesión con la nueva)
const resetPassword = asyncHandler(async (req, res) => {
  const token = readResetToken(req.params.token);
  const newPassword = readPassword((req.body || {}).new_password, { checkLength: true, label: 'La contraseña nueva' });
  await authService.resetPassword(token, newPassword);
  res.json({ message: 'Tu contraseña se cambió. Ya puedes iniciar sesión' });
});

module.exports = {
  readEmail,
  readNewAccountEmail,
  readUsername,
  getConfig,
  register,
  login,
  me,
  changePassword,
  forgotPassword,
  checkResetToken,
  resetPassword,
};
