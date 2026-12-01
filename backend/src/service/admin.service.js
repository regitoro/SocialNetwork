const { Op, QueryTypes } = require('sequelize');
const sequelize = require('../libs/sequelize');
const bcrypt = require('bcryptjs');
const { User, Role, Profile, SimulatedEmail } = require('../models');
const { ROLES } = require('../libs/roles');
const { HttpError } = require('../libs/errors');
const {
  ACCOUNT_EVENTS,
  ADMIN_EVENTS,
  ADMIN_ACTIONS,
  USER_STATUS,
  EMAILS_PAGE_SIZE,
  MAX_EMAILS_PAGE_SIZE,
} = require('../libs/admin');
const { SALT_ROUNDS, generateTempPassword } = require('../libs/auth');
const { NOTIFICATION_TYPES } = require('../libs/notificationTypes');
const { sendMail } = require('../libs/mailer');
const { accountApprovedEmail, tempPasswordEmail } = require('../libs/emailTemplates');
const { emitToUser, disconnectUser, runAfterCommit } = require('../libs/socket');
const { REPORT_STATUS, excludeOwnReportsSql } = require('../libs/reports');
const mediaService = require('./media.service');
const { escapeLike, userSearchQuery } = require('./users.service');
const notificationsService = require('./notifications.service');
// auth.service requiere este archivo (register avisa a los administradores): se pide dentro de la función
const authService = () => require('./auth.service');
const moderationService = () => require('./moderation.service');
const { MODERATION_TYPES } = require('../libs/moderation');

// Panel de administración: estadísticas, lista de usuarios, cambio de rol, suspensión, aprobación de cuentas,
// creación de usuarios, contraseñas temporales y la bandeja de correos simulados.
// Solo lo usa un Administrador (el router aplica authorize una sola vez para todo /admin).

const DEFAULT_PAGE_SIZE = 20;
const MAX_PAGE_SIZE = 50;
const MAX_QUERY_LENGTH = 100;
const NEW_DAYS = 7; // "nuevos en los últimos 7 días"

// --- Regla única de permisos ---

// ÚNICO lugar con las reglas para gestionar una cuenta:
// - Nadie se cambia el rol, se suspende ni se restablece la contraseña a sí mismo → 400.
// - Siempre queda al menos un Administrador activo: no se puede degradar ni suspender al último → 409.
// action: { type: ADMIN_ACTIONS.*, role? } (role = nombre del rol nuevo, solo en CHANGE_ROLE).
// Debe ir dentro de la transacción del cambio: bloquea las filas de los administradores activos (FOR UPDATE),
// así dos administradores que se degradan al mismo tiempo no pueden dejar el sistema sin ninguno.
async function assertCanManageUser(admin, target, action, { transaction } = {}) {
  if (admin.id === target.id) {
    throw new HttpError(
      400,
      action.type === ADMIN_ACTIONS.RESET_PASSWORD
        ? 'No puedes restablecer tu propia contraseña desde el panel; cámbiala en tu perfil'
        : action.type === ADMIN_ACTIONS.RENAME
          ? 'No puedes corregir tu propio nombre desde el panel; pídeselo a otro administrador'
          : 'No puedes cambiar tu propio rol ni suspender tu propia cuenta'
    );
  }

  const targetIsActiveAdmin = target.is_active && target.role.name === ROLES.ADMINISTRADOR;
  const removesAdmin =
    action.type === ADMIN_ACTIONS.SUSPEND ||
    (action.type === ADMIN_ACTIONS.CHANGE_ROLE && action.role !== ROLES.ADMINISTRADOR);
  if (!targetIsActiveAdmin || !removesAdmin) return;

  const activeAdmins = await User.findAll({
    where: { is_active: true, is_approved: true, role_id: target.role_id },
    attributes: ['id'],
    lock: transaction ? transaction.LOCK.UPDATE : undefined,
    transaction,
  });
  if (!activeAdmins.some((user) => user.id !== target.id)) {
    throw new HttpError(409, 'Debe existir al menos un administrador activo');
  }
}

// --- Consultas y formato ---

// Rol y avatar en la misma consulta; posts_count y warnings_count (advertencias de moderación) como subconsultas
// (sin una consulta por usuario)
const adminUserQuery = () => ({
  attributes: [
    'id',
    'username',
    'full_name',
    'email',
    'is_active',
    'is_approved',
    'must_change_password',
    'createdAt',
    [sequelize.literal('(SELECT COUNT(*)::int FROM posts WHERE posts.user_id = "User"."id")'), 'posts_count'],
    [
      sequelize.literal(
        `(SELECT COUNT(*)::int FROM moderation_actions AS ma WHERE ma.user_id = "User"."id" AND ma.type = '${MODERATION_TYPES.WARNING}')`
      ),
      'warnings_count',
    ],
  ],
  include: [
    { model: Role, as: 'role', attributes: ['name'] },
    { model: Profile, as: 'profile', attributes: ['avatar_id'], include: [mediaService.avatarInclude()] },
  ],
});

// Formato único de un usuario en el panel
function formatAdminUser(user) {
  return {
    id: user.id,
    username: user.username,
    full_name: user.full_name,
    email: user.email,
    role: user.role ? user.role.name : null,
    is_active: user.is_active,
    is_approved: user.is_approved,
    must_change_password: user.must_change_password,
    avatar_url: mediaService.getAvatarUrl(user.profile),
    created_at: user.createdAt,
    posts_count: user.get('posts_count'),
    warnings_count: user.get('warnings_count'),
  };
}

async function getAdminUser(userId) {
  const user = await User.findByPk(userId, adminUserQuery());
  return formatAdminUser(user);
}

// Usuario a modificar (con su rol), bloqueado hasta el final de la transacción. 404 si no existe.
async function findTarget(userId, transaction) {
  const target = await User.findByPk(userId, {
    attributes: ['id', 'username', 'full_name', 'email', 'role_id', 'is_active', 'is_approved'],
    include: [{ model: Role, as: 'role', attributes: ['name'], required: true }],
    lock: { level: transaction.LOCK.UPDATE, of: User }, // FOR UPDATE OF "User": solo bloquea la fila del usuario
    transaction,
  });
  if (!target) {
    throw new HttpError(404, 'Usuario no encontrado');
  }
  return target;
}

// --- Estadísticas ---

// Dos consultas en total: una agrupada por rol (usuarios) y otra con los totales de posts, mensajes y reportes.
// pending_reports: los pendientes que admin puede revisar (sin los reportes sobre él; misma regla que excludeOwnReports).
async function getStats(admin) {
  const since = `NOW() - INTERVAL '${NEW_DAYS} days'`;
  const [roleRows, [counts]] = await Promise.all([
    sequelize.query(
      `SELECT r.name AS role,
              COUNT(u.id)::int AS total,
              COUNT(u.id) FILTER (WHERE u.is_active AND u.is_approved)::int AS active,
              COUNT(u.id) FILTER (WHERE NOT u.is_active AND u.is_approved)::int AS suspended,
              COUNT(u.id) FILTER (WHERE NOT u.is_approved)::int AS pending,
              COUNT(u.id) FILTER (WHERE u.created_at >= ${since})::int AS new_recent
       FROM roles AS r
       LEFT JOIN users AS u ON u.role_id = r.id
       GROUP BY r.id, r.name
       ORDER BY r.id`,
      { type: QueryTypes.SELECT }
    ),
    sequelize.query(
      `SELECT (SELECT COUNT(*)::int FROM posts) AS posts_total,
              (SELECT COUNT(*)::int FROM posts WHERE created_at >= ${since}) AS posts_recent,
              (SELECT COUNT(*)::int FROM messages) AS messages_total,
              (SELECT COUNT(*)::int FROM reports AS r
               WHERE r.status = :pending AND ${excludeOwnReportsSql(admin.id, 'r')}) AS pending_reports`,
      { replacements: { pending: REPORT_STATUS.PENDING }, type: QueryTypes.SELECT }
    ),
  ]);

  const sum = (field) => roleRows.reduce((total, row) => total + row[field], 0);
  return {
    users: {
      // total = active + suspended + pending_approval
      total: sum('total'),
      active: sum('active'),
      suspended: sum('suspended'),
      pending_approval: sum('pending'),
      new_last_7_days: sum('new_recent'),
      by_role: roleRows.map((row) => ({ role: row.role, total: row.total, active: row.active })),
    },
    posts: { total: counts.posts_total, last_7_days: counts.posts_recent },
    messages: { total: counts.messages_total },
    pending_reports: counts.pending_reports,
  };
}

// --- Lista de usuarios ---

// Paginación por PÁGINA (la tabla necesita el total y los números de página).
// q busca en el nombre completo, el username o el email, sin acentos (userSearchQuery: los que empiezan con q
// primero); role y status filtran. Todo ya viene validado por el controller.
async function listUsers({ q, role, status, page = 1, limit } = {}) {
  const size = Math.min(limit || DEFAULT_PAGE_SIZE, MAX_PAGE_SIZE);
  const where = {};
  const search = q ? userSearchQuery(q) : null;
  if (search) where[Op.and] = [search.where];
  if (role) where['$role.name$'] = role;
  if (status === USER_STATUS.PENDING) where.is_approved = false;
  else if (status) Object.assign(where, { is_approved: true, is_active: status === USER_STATUS.ACTIVE });

  // count y filas en la misma llamada (dos consultas: COUNT + página). Los include son 1 a 1: no duplican filas.
  const { count, rows } = await User.findAndCountAll({
    ...adminUserQuery(),
    where,
    // Con búsqueda: primero los que empiezan con q; sin búsqueda: los más nuevos primero
    order: search ? search.order : [['createdAt', 'DESC'], ['id', 'DESC']],
    limit: size,
    offset: (page - 1) * size,
  });

  return {
    users: rows.map(formatAdminUser),
    total: count,
    page,
    total_pages: Math.ceil(count / size),
  };
}

// --- Acciones (las dos devuelven el usuario actualizado) ---

// roleName ya viene validado contra ROLES. El usuario recibe account:role-changed después del commit.
async function changeRole(admin, userId, roleName) {
  await sequelize.transaction(async (transaction) => {
    const target = await findTarget(userId, transaction);
    await assertCanManageUser(admin, target, { type: ADMIN_ACTIONS.CHANGE_ROLE, role: roleName }, { transaction });
    if (target.role.name === roleName) return; // ya tiene ese rol: nada que cambiar ni avisar

    const role = await Role.findOne({ where: { name: roleName }, transaction });
    if (!role) {
      throw new HttpError(500, `No existe el rol ${roleName}. Ejecuta "npm run seed"`);
    }
    await target.update({ role_id: role.id }, { transaction });
    // authenticate lee el rol de la BD en cada petición: el token viejo ya usa el rol nuevo.
    // El aviso es para que el frontend recargue el usuario (menú, niveles de publicación, rutas).
    runAfterCommit(transaction, () => emitToUser(userId, ACCOUNT_EVENTS.ROLE_CHANGED, { role: roleName }));
  });
  return getAdminUser(userId);
}

// Suspender (is_active = false) o reactivar. No se borra nada: sus posts y comentarios dejan de verse
// (buildVisibilityFilter) y vuelven a aparecer al reactivar la cuenta.
async function setStatus(admin, userId, isActive) {
  await sequelize.transaction(async (transaction) => {
    const target = await findTarget(userId, transaction);
    const type = isActive ? ADMIN_ACTIONS.REACTIVATE : ADMIN_ACTIONS.SUSPEND;
    await assertCanManageUser(admin, target, { type }, { transaction });
    if (target.is_active === isActive) return; // ya estaba así

    await target.update({ is_active: isActive }, { transaction });
    if (!isActive) {
      // Primero el aviso (el frontend cierra la sesión) y después se cortan todas sus conexiones
      runAfterCommit(transaction, () => {
        emitToUser(userId, ACCOUNT_EVENTS.SUSPENDED, {});
        disconnectUser(userId);
      });
    }
  });
  return getAdminUser(userId);
}

// Corrige el nombre completo (errores de escritura). Solo un Administrador; no el propio (assertCanManageUser).
// El username y el correo no cambian nunca. fullName ya viene validado (readFullName). → el usuario actualizado
async function renameUser(admin, userId, fullName) {
  await sequelize.transaction(async (transaction) => {
    const target = await findTarget(userId, transaction);
    await assertCanManageUser(admin, target, { type: ADMIN_ACTIONS.RENAME }, { transaction });
    await target.update({ full_name: fullName }, { transaction });
  });
  return getAdminUser(userId);
}

// --- Aprobación de cuentas ---

// Ids de los administradores activos y aprobados (a quienes se avisa de una cuenta nueva)
async function findActiveAdminIds({ transaction } = {}) {
  const admins = await User.findAll({
    where: { is_active: true, is_approved: true, '$role.name$': ROLES.ADMINISTRADOR },
    attributes: ['id'],
    include: [{ model: Role, as: 'role', attributes: [] }],
    transaction,
  });
  return admins.map((admin) => admin.id);
}

// Cuentas que esperan aprobación (insignia del menú y de la pestaña Usuarios)
const countPendingApprovals = () => User.count({ where: { is_approved: false } });

// Manda a todos los administradores el contador de pendientes (es el mismo para todos). Nunca lanza.
async function emitPendingApprovals() {
  try {
    const [pending_count, adminIds] = await Promise.all([countPendingApprovals(), findActiveAdminIds()]);
    adminIds.forEach((id) => emitToUser(id, ADMIN_EVENTS.PENDING_USERS, { pending_count }));
  } catch (error) {
    console.error('No se pudo avisar el contador de cuentas pendientes:', error);
  }
}

// Quita de TODOS los administradores el aviso account_request de esa cuenta (ya se aprobó o se rechazó)
const removeAccountRequest = (userId, transaction) =>
  notificationsService.removeManyByReference(
    { types: [NOTIFICATION_TYPES.ACCOUNT_REQUEST], referenceId: userId },
    { transaction }
  );

// Aprueba una cuenta pendiente (409 si ya estaba aprobada) y le manda el correo simulado "Tu cuenta fue aprobada"
async function approveUser(admin, userId) {
  const target = await sequelize.transaction(async (transaction) => {
    const user = await findTarget(userId, transaction);
    if (user.is_approved) throw new HttpError(409, 'Esta cuenta ya está aprobada');
    await user.update({ is_approved: true }, { transaction });
    await removeAccountRequest(user.id, transaction);
    runAfterCommit(transaction, emitPendingApprovals);
    return user;
  });
  await sendMail({ to: target.email, userId: target.id, ...accountApprovedEmail({ name: target.full_name }) });
  return getAdminUser(userId);
}

// Rechaza (BORRA) una cuenta que nunca fue aprobada. Una aprobada no se borra así → 409 (se suspende).
async function rejectUser(admin, userId) {
  await sequelize.transaction(async (transaction) => {
    const user = await findTarget(userId, transaction);
    if (user.is_approved) {
      throw new HttpError(409, 'Solo se pueden rechazar cuentas pendientes de aprobación; para las demás usa Suspender');
    }
    await removeAccountRequest(user.id, transaction);
    // Sus avisos de moderación (si tuviera) y las imágenes que solo ellos conservaban: el cascade de la BD borraría
    // las filas, pero no los archivos
    await moderationService().deleteModerationActions({ user_id: user.id }, { transaction });
    await user.destroy({ transaction }); // su perfil y lo demás se borran en cascada
    runAfterCommit(transaction, emitPendingApprovals);
  });
}

// --- Contraseñas temporales ---

// El Administrador crea una cuenta YA aprobada con una contraseña temporal (debe cambiarla al entrar). La contraseña
// se devuelve UNA sola vez (no se guarda en ningún lado más que como hash) y se manda como correo simulado.
// → { user, temp_password }
async function createUser(admin, { fullName, email, role }) {
  const password = generateTempPassword();
  const userId = await sequelize.transaction(async (transaction) => {
    const user = await authService().createAccount(
      { fullName, email, password, roleName: role, isApproved: true, mustChangePassword: true },
      { transaction }
    );
    return user.id;
  });
  await sendMail({
    to: email,
    userId,
    ...tempPasswordEmail({ name: fullName, email, password, isNewAccount: true }),
  });
  return { user: await getAdminUser(userId), temp_password: password };
}

// Nueva contraseña temporal para cualquier usuario aprobado (no a uno mismo: assertCanManageUser). Cierra todas
// sus sesiones (password_changed_at) y desconecta sus sockets. → { user, temp_password } (la contraseña, una vez)
async function resetUserPassword(admin, userId) {
  const password = generateTempPassword();
  const passwordHash = await bcrypt.hash(password, SALT_ROUNDS);
  const target = await sequelize.transaction(async (transaction) => {
    const user = await findTarget(userId, transaction);
    await assertCanManageUser(admin, user, { type: ADMIN_ACTIONS.RESET_PASSWORD }, { transaction });
    if (!user.is_approved) throw new HttpError(409, 'La cuenta está pendiente de aprobación');
    await user.update({ ...authService().passwordFields(passwordHash), must_change_password: true }, { transaction });
    runAfterCommit(transaction, () => disconnectUser(user.id));
    return user;
  });
  await sendMail({
    to: target.email,
    userId: target.id,
    ...tempPasswordEmail({ name: target.full_name, email: target.email, password, isNewAccount: false }),
  });
  return { user: await getAdminUser(userId), temp_password: password };
}

// --- Correos simulados ---

const formatEmailSummary = (email) => ({
  id: email.id,
  user_id: email.user_id,
  to_email: email.to_email,
  subject: email.subject,
  created_at: email.createdAt,
});

// Del más reciente al más antiguo, por página; q busca en el destinatario o el asunto
// → { emails: [{ id, user_id, to_email, subject, created_at }], total, page, total_pages }
async function listEmails({ q, page = 1, limit } = {}) {
  const size = Math.min(limit || EMAILS_PAGE_SIZE, MAX_EMAILS_PAGE_SIZE);
  const where = {};
  if (q) {
    const pattern = `%${escapeLike(q)}%`;
    where[Op.or] = [{ to_email: { [Op.iLike]: pattern } }, { subject: { [Op.iLike]: pattern } }];
  }
  const { count, rows } = await SimulatedEmail.findAndCountAll({
    where,
    attributes: ['id', 'user_id', 'to_email', 'subject', 'createdAt'],
    order: [['createdAt', 'DESC'], ['id', 'DESC']],
    limit: size,
    offset: (page - 1) * size,
  });
  return { emails: rows.map(formatEmailSummary), total: count, page, total_pages: Math.ceil(count / size) };
}

// El correo completo (con body_text y body_html) o 404
async function getEmail(id) {
  const email = await SimulatedEmail.findByPk(id);
  if (!email) throw new HttpError(404, 'Correo no encontrado');
  return { ...formatEmailSummary(email), body_text: email.body_text, body_html: email.body_html };
}

module.exports = {
  MAX_QUERY_LENGTH,
  assertCanManageUser,
  getStats,
  listUsers,
  changeRole,
  setStatus,
  findActiveAdminIds,
  countPendingApprovals,
  emitPendingApprovals,
  approveUser,
  rejectUser,
  createUser,
  resetUserPassword,
  renameUser,
  listEmails,
  getEmail,
};
