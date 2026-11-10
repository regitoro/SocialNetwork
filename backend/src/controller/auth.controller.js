const authService = require('../service/auth.service');
const { HttpError, asyncHandler } = require('../libs/errors');

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const MIN_PASSWORD = 8;
const MAX_USERNAME = 100;
const MAX_EMAIL = 150;

// --- Validaciones reutilizables (lanzan 400 si algo está mal) ---

function readEmail(value) {
  const email = typeof value === 'string' ? value.trim().toLowerCase() : '';
  if (!EMAIL_REGEX.test(email) || email.length > MAX_EMAIL) {
    throw new HttpError(400, 'El email no es válido');
  }
  return email;
}

function readPassword(value, { checkLength }) {
  if (typeof value !== 'string' || value.length === 0) {
    throw new HttpError(400, 'La contraseña es obligatoria');
  }
  if (checkLength && value.length < MIN_PASSWORD) {
    throw new HttpError(400, `La contraseña debe tener al menos ${MIN_PASSWORD} caracteres`);
  }
  return value;
}

function readUsername(value) {
  const username = typeof value === 'string' ? value.trim() : '';
  if (!username) {
    throw new HttpError(400, 'El nombre de usuario es obligatorio');
  }
  if (username.length > MAX_USERNAME) {
    throw new HttpError(400, `El nombre de usuario debe tener máximo ${MAX_USERNAME} caracteres`);
  }
  return username;
}

function readBirthdate(value) {
  if (value === undefined || value === null || value === '') return null;
  const isValid = typeof value === 'string'
    && DATE_REGEX.test(value)
    && !Number.isNaN(Date.parse(value));
  if (!isValid) {
    throw new HttpError(400, 'La fecha de nacimiento debe tener el formato AAAA-MM-DD');
  }
  return value;
}

// --- Handlers ---

const register = asyncHandler(async (req, res) => {
  const body = req.body || {};
  const user = await authService.register({
    username: readUsername(body.username),
    email: readEmail(body.email),
    password: readPassword(body.password, { checkLength: true }),
    birthdate: readBirthdate(body.birthdate),
  });
  res.status(201).json({ user });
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

const me = asyncHandler(async (req, res) => {
  const user = await authService.getMe(req.user.id);
  res.json({ user });
});

module.exports = { register, login, me };
