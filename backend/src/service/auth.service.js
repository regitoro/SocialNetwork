const bcrypt = require('bcryptjs');
const { Op } = require('sequelize');
const sequelize = require('../libs/sequelize');
const { Role, User, Profile, Recover } = require('../models');
const { ROLES } = require('../libs/roles');
const { HttpError } = require('../libs/errors');
const { signToken } = require('../libs/jwt');
const { sendMail } = require('../libs/mailer');
const { passwordResetEmail } = require('../libs/emailTemplates');
const { SALT_ROUNDS, RESET_TOKEN_TTL_MS, AUTH_MESSAGES, generateResetToken, hashToken } = require('../libs/auth');
const { NOTIFICATION_TYPES } = require('../libs/notificationTypes');
const { avatarInclude, getAvatarUrl } = require('./media.service');

// Cuentas: registro (queda pendiente de aprobación), login, sesión (authenticate), cambio de contraseña y
// recuperación por correo (simulado, ver libs/mailer.js).
//
// Dependencias circulares: libs/socket.js requiere este archivo (para autenticar sockets), y notifications.service
// y admin.service requieren libs/socket.js. Por eso esos tres se piden DENTRO de las funciones que los usan.
const socketLib = () => require('../libs/socket');
const notificationsService = () => require('./notifications.service');
const adminService = () => require('./admin.service');

const INVALID_RESET_LINK = 'El enlace no es válido o ya expiró';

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
// must_change_password: el frontend obliga a cambiar la contraseña temporal antes de usar la app.
function formatUser(user) {
  return {
    id: user.id,
    username: user.username,
    email: user.email,
    role: user.role ? user.role.name : null,
    avatar_url: getAvatarUrl(user.profile),
    must_change_password: Boolean(user.must_change_password),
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

const hashPassword = (password) => bcrypt.hash(password, SALT_ROUNDS);

// Crea usuario + perfil en la transacción recibida (la usan el registro y el Administrador al crear usuarios).
// 409 si el email o el username ya existen. → el usuario creado
async function createAccount(
  { username, email, password, birthdate = null, roleName = ROLES.ALUMNO, isApproved = false, mustChangePassword = false },
  { transaction }
) {
  // El username se compara SIN distinguir mayúsculas: "Ana" y "ana" no pueden ser dos cuentas distintas
  // (una podría hacerse pasar por la otra). Se guarda tal como lo escribió.
  const sameUsername = sequelize.where(sequelize.fn('lower', sequelize.col('username')), username.toLowerCase());
  const existing = await User.findOne({ where: { [Op.or]: [{ email }, sameUsername] }, transaction });
  if (existing) {
    throw new HttpError(409, existing.email === email ? 'El email ya está registrado' : 'El nombre de usuario ya está en uso');
  }
  const role = await Role.findOne({ where: { name: roleName }, transaction });
  if (!role) throw new HttpError(500, `No existe el rol ${roleName}. Ejecuta "npm run seed"`);

  const user = await User.create(
    {
      username,
      email,
      password_hash: await hashPassword(password),
      role_id: role.id,
      is_approved: isApproved,
      must_change_password: mustChangePassword,
    },
    { transaction }
  );
  await Profile.create({ user_id: user.id, birthdate }, { transaction });
  return user;
}

// Registro público: siempre Alumno y PENDIENTE de aprobación (no inicia sesión ni recibe token).
// Avisa a todos los administradores activos (account_request) y actualiza su contador de pendientes.
async function register({ username, email, password, birthdate }) {
  const admins = await adminService().findActiveAdminIds();
  await sequelize.transaction(async (transaction) => {
    const user = await createAccount({ username, email, password, birthdate }, { transaction });
    await notificationsService().notifyMany(
      admins,
      { actorId: user.id, type: NOTIFICATION_TYPES.ACCOUNT_REQUEST, referenceId: user.id },
      { transaction }
    );
    socketLib().runAfterCommit(transaction, () => adminService().emitPendingApprovals());
  });
  return { pending: true };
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
  if (!user.is_active) throw new HttpError(403, AUTH_MESSAGES.SUSPENDED);
  if (!user.is_approved) throw new HttpError(403, AUTH_MESSAGES.PENDING);

  // Con contraseña temporal sí entra, pero formatUser lleva must_change_password y authenticate solo le permite
  // /auth/me y /auth/change-password hasta que la cambie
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

// La usan authenticate y la autenticación del socket: el usuario del token (payload) debe existir, estar activo y
// aprobado, y el token debe ser POSTERIOR al último cambio de contraseña (si no, 401: así cambiar o restablecer la
// contraseña cierra las demás sesiones). allowPasswordChange: true solo en las rutas que puede usar alguien con
// contraseña temporal (/auth/me y /auth/change-password); en las demás → 403.
async function getActiveUser(payload, { allowPasswordChange = false } = {}) {
  const user = await findUserById(payload.id);
  if (!user) throw new HttpError(401, 'Usuario no encontrado');
  if (!user.is_active) throw new HttpError(403, AUTH_MESSAGES.SUSPENDED);
  if (!user.is_approved) throw new HttpError(403, AUTH_MESSAGES.PENDING);
  if (user.password_changed_at && payload.iat * 1000 < user.password_changed_at.getTime()) {
    throw new HttpError(401, AUTH_MESSAGES.SESSION_EXPIRED);
  }
  if (user.must_change_password && !allowPasswordChange) {
    throw new HttpError(403, AUTH_MESSAGES.MUST_CHANGE_PASSWORD);
  }
  return formatUser(user);
}

// Guarda una contraseña nueva: quita la temporal y marca password_changed_at (los tokens anteriores dejan de servir)
function passwordFields(passwordHash) {
  return { password_hash: passwordHash, must_change_password: false, password_changed_at: new Date() };
}

// Cambiar la contraseña (también la temporal). La nueva debe ser distinta de la actual. Cierra las demás sesiones
// y devuelve un token NUEVO para esta. → { token, user }
async function changePassword(userId, { currentPassword, newPassword }) {
  const user = await User.scope('withPassword').findByPk(userId, { include: USER_INCLUDE });
  if (!user) throw new HttpError(404, 'Usuario no encontrado');
  // 400 (y no 401): un 401 haría que el frontend cerrara la sesión
  if (!(await bcrypt.compare(currentPassword, user.password_hash))) {
    throw new HttpError(400, 'La contraseña actual no es correcta');
  }
  if (currentPassword === newPassword) {
    throw new HttpError(400, 'La contraseña nueva debe ser distinta de la actual');
  }

  await user.update(passwordFields(await hashPassword(newPassword)));
  // Las otras pestañas y dispositivos se desconectan (sus tokens ya no sirven); esta se reconecta con el token nuevo
  socketLib().disconnectUser(user.id);
  const token = signToken({ id: user.id, role: user.role.name }); // después del update: iat > password_changed_at
  return { token, user: formatUser(user) };
}

// --- Recuperar contraseña ---

// Si el email es de un usuario activo y aprobado: crea un enlace de un solo uso (en la BD solo el hash del token),
// invalida los anteriores sin usar y manda el correo simulado. Si no, no hace nada. Nunca devuelve el token: el
// controller responde SIEMPRE el mismo mensaje.
async function forgotPassword(email) {
  const user = await User.findOne({ where: { email, is_active: true, is_approved: true } });
  if (!user) return;

  const token = generateResetToken();
  await sequelize.transaction(async (transaction) => {
    await Recover.destroy({ where: { user_id: user.id, used_at: null }, transaction });
    await Recover.create(
      { user_id: user.id, token: hashToken(token), expires_at: new Date(Date.now() + RESET_TOKEN_TTL_MS) },
      { transaction }
    );
  });

  const mail = passwordResetEmail({ username: user.username, token, minutes: RESET_TOKEN_TTL_MS / 60000 });
  await sendMail({ to: user.email, userId: user.id, ...mail });
}

// El enlace que user puede usar (no usado, no vencido y con su usuario activo y aprobado) o 400
async function findValidRecover(token, { transaction } = {}) {
  const recover = await Recover.findOne({
    where: { token: hashToken(token) },
    include: [{ model: User, as: 'user', attributes: ['id', 'is_active', 'is_approved'] }],
    lock: transaction ? { level: transaction.LOCK.UPDATE, of: Recover } : undefined,
    transaction,
  });
  const valid =
    recover && !recover.used_at && recover.expires_at > new Date() && recover.user?.is_active && recover.user.is_approved;
  if (!valid) throw new HttpError(400, INVALID_RESET_LINK);
  return recover;
}

// Para que el frontend decida si muestra el formulario o "El enlace no es válido o ya expiró"
async function checkResetToken(token) {
  await findValidRecover(token);
  return { valid: true };
}

// Cambia la contraseña con el enlace: lo marca como usado, quita la contraseña temporal, cierra todas las sesiones
// y desconecta sus sockets. Con FOR UPDATE, dos envíos del mismo enlace no pueden usarlo dos veces.
async function resetPassword(token, newPassword) {
  const passwordHash = await hashPassword(newPassword);
  const userId = await sequelize.transaction(async (transaction) => {
    const recover = await findValidRecover(token, { transaction });
    await User.update(passwordFields(passwordHash), { where: { id: recover.user_id }, transaction });
    await recover.update({ used_at: new Date() }, { transaction });
    return recover.user_id;
  });
  socketLib().disconnectUser(userId);
}

module.exports = {
  INVALID_RESET_LINK,
  formatUser,
  hashPassword,
  passwordFields,
  createAccount,
  register,
  login,
  getMe,
  getActiveUser,
  changePassword,
  forgotPassword,
  checkResetToken,
  resetPassword,
};
