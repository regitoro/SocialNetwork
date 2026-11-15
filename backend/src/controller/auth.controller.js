const authService = require('../service/auth.service');
const { HttpError, asyncHandler } = require('../libs/errors');
const { readBirthdate } = require('../libs/validators');

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
// Chocarían con las rutas /users/me y /users/search (el perfil sería /users/:username)
const RESERVED_USERNAMES = ['me', 'search'];
const MIN_PASSWORD = 8;
// Mínimo 3: el buscador de usuarios exige al menos 2 caracteres (MIN_SEARCH_LENGTH), así que un username
// más corto nunca se podría encontrar
const MIN_USERNAME = 3;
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
