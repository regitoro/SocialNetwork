const bcrypt = require('bcryptjs');
const { Op } = require('sequelize');
const sequelize = require('../libs/sequelize');
const { Role, User, Profile } = require('../models');
const { ROLES } = require('../libs/roles');
const { HttpError } = require('../libs/errors');
const { signToken } = require('../libs/jwt');
const { avatarInclude, getAvatarUrl } = require('./media.service');

const SALT_ROUNDS = 10;

// Relaciones que siempre necesitamos para armar la respuesta del usuario
const USER_INCLUDE = [
  { model: Role, as: 'role', attributes: ['name'] },
  {
    model: Profile,
    as: 'profile',
    attributes: ['avatar_id', 'bio', 'birthdate', 'is_private'],
    include: [avatarInclude()],
  },
];

// Formato único de respuesta de un usuario. Nunca incluye password_hash.
function formatUser(user) {
  return {
    id: user.id,
    username: user.username,
    email: user.email,
    role: user.role ? user.role.name : null,
    avatar_url: getAvatarUrl(user.profile),
    profile: user.profile
      ? {
          avatar_id: user.profile.avatar_id,
          bio: user.profile.bio,
          birthdate: user.profile.birthdate,
          is_private: user.profile.is_private,
        }
      : null,
  };
}

function findUserById(id) {
  return User.findByPk(id, { include: USER_INCLUDE });
}

async function register({ username, email, password, birthdate }) {
  const existing = await User.findOne({
    where: { [Op.or]: [{ email }, { username }] },
  });
  if (existing) {
    const message = existing.email === email
      ? 'El email ya está registrado'
      : 'El nombre de usuario ya está en uso';
    throw new HttpError(409, message);
  }

  const studentRole = await Role.findOne({ where: { name: ROLES.ALUMNO } });
  if (!studentRole) {
    throw new HttpError(500, `No existe el rol ${ROLES.ALUMNO}. Ejecuta "npm run seed"`);
  }

  const password_hash = await bcrypt.hash(password, SALT_ROUNDS);

  // Si falla la creación del profile, también se deshace la del user
  const userId = await sequelize.transaction(async (transaction) => {
    const user = await User.create(
      { username, email, password_hash, role_id: studentRole.id },
      { transaction }
    );
    await Profile.create(
      { user_id: user.id, birthdate: birthdate || null },
      { transaction }
    );
    return user.id;
  });

  return formatUser(await findUserById(userId));
}

async function login({ email, password }) {
  const user = await User.scope('withPassword').findOne({
    where: { email },
    include: USER_INCLUDE,
  });

  // Mismo mensaje si no existe el email o si la contraseña está mal
  const validPassword = user && (await bcrypt.compare(password, user.password_hash));
  if (!validPassword) {
    throw new HttpError(401, 'Credenciales incorrectas');
  }
  if (!user.is_active) {
    throw new HttpError(403, 'Cuenta suspendida');
  }

  const token = signToken({ id: user.id, role: user.role.name });
  return { token, user: formatUser(user) };
}

async function getMe(userId) {
  const user = await findUserById(userId);
  if (!user) {
    throw new HttpError(404, 'Usuario no encontrado');
  }
  return formatUser(user);
}

// Usado por el middleware authenticate: el usuario del token debe existir y estar activo
async function getActiveUser(userId) {
  const user = await findUserById(userId);
  if (!user) {
    throw new HttpError(401, 'Usuario no encontrado');
  }
  if (!user.is_active) {
    throw new HttpError(403, 'Cuenta suspendida');
  }
  return formatUser(user);
}

module.exports = { register, login, getMe, getActiveUser };
