const { Op, QueryTypes } = require('sequelize');
const sequelize = require('../libs/sequelize');
const { User, Role, Profile } = require('../models');
const { ROLES } = require('../libs/roles');
const { HttpError } = require('../libs/errors');
const { ACCOUNT_EVENTS, ADMIN_ACTIONS, USER_STATUS } = require('../libs/admin');
const { emitToUser, disconnectUser, runAfterCommit } = require('../libs/socket');
const { REPORT_STATUS, excludeOwnReportsSql } = require('../libs/reports');
const mediaService = require('./media.service');
const { escapeLike } = require('./users.service');

// Panel de administración: estadísticas, lista de usuarios, cambio de rol y suspensión.
// Solo lo usa un Administrador (el router aplica authorize una sola vez para todo /admin).

const DEFAULT_PAGE_SIZE = 20;
const MAX_PAGE_SIZE = 50;
const MAX_QUERY_LENGTH = 100;
const NEW_DAYS = 7; // "nuevos en los últimos 7 días"

// --- Regla única de permisos ---

// ÚNICO lugar con las reglas para gestionar una cuenta:
// - Nadie se cambia el rol ni se suspende a sí mismo → 400.
// - Siempre queda al menos un Administrador activo: no se puede degradar ni suspender al último → 409.
// action: { type: ADMIN_ACTIONS.*, role? } (role = nombre del rol nuevo, solo en CHANGE_ROLE).
// Debe ir dentro de la transacción del cambio: bloquea las filas de los administradores activos (FOR UPDATE),
// así dos administradores que se degradan al mismo tiempo no pueden dejar el sistema sin ninguno.
async function assertCanManageUser(admin, target, action, { transaction } = {}) {
  if (admin.id === target.id) {
    throw new HttpError(400, 'No puedes cambiar tu propio rol ni suspender tu propia cuenta');
  }

  const targetIsActiveAdmin = target.is_active && target.role.name === ROLES.ADMINISTRADOR;
  const removesAdmin =
    action.type === ADMIN_ACTIONS.SUSPEND ||
    (action.type === ADMIN_ACTIONS.CHANGE_ROLE && action.role !== ROLES.ADMINISTRADOR);
  if (!targetIsActiveAdmin || !removesAdmin) return;

  const activeAdmins = await User.findAll({
    where: { is_active: true, role_id: target.role_id },
    attributes: ['id'],
    lock: transaction ? transaction.LOCK.UPDATE : undefined,
    transaction,
  });
  if (!activeAdmins.some((user) => user.id !== target.id)) {
    throw new HttpError(409, 'Debe existir al menos un administrador activo');
  }
}

// --- Consultas y formato ---

// Rol y avatar en la misma consulta; posts_count como subconsulta (sin una consulta por usuario)
const adminUserQuery = () => ({
  attributes: [
    'id',
    'username',
    'email',
    'is_active',
    'createdAt',
    [sequelize.literal('(SELECT COUNT(*)::int FROM posts WHERE posts.user_id = "User"."id")'), 'posts_count'],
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
    email: user.email,
    role: user.role ? user.role.name : null,
    is_active: user.is_active,
    avatar_url: mediaService.getAvatarUrl(user.profile),
    created_at: user.createdAt,
    posts_count: user.get('posts_count'),
  };
}

async function getAdminUser(userId) {
  const user = await User.findByPk(userId, adminUserQuery());
  return formatAdminUser(user);
}

// Usuario a modificar (con su rol), bloqueado hasta el final de la transacción. 404 si no existe.
async function findTarget(userId, transaction) {
  const target = await User.findByPk(userId, {
    attributes: ['id', 'role_id', 'is_active'],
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
              COUNT(u.id) FILTER (WHERE u.is_active)::int AS active,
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
  const total = sum('total');
  const active = sum('active');
  return {
    users: {
      total,
      active,
      suspended: total - active,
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
// q busca en username o email; role y status filtran. Todo ya viene validado por el controller.
async function listUsers({ q, role, status, page = 1, limit } = {}) {
  const size = Math.min(limit || DEFAULT_PAGE_SIZE, MAX_PAGE_SIZE);
  const where = {};
  if (q) {
    const pattern = `%${escapeLike(q)}%`;
    where[Op.or] = [{ username: { [Op.iLike]: pattern } }, { email: { [Op.iLike]: pattern } }];
  }
  if (role) where['$role.name$'] = role;
  if (status) where.is_active = status === USER_STATUS.ACTIVE;

  // count y filas en la misma llamada (dos consultas: COUNT + página). Los include son 1 a 1: no duplican filas.
  const { count, rows } = await User.findAndCountAll({
    ...adminUserQuery(),
    where,
    order: [['createdAt', 'DESC'], ['id', 'DESC']],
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

module.exports = {
  MAX_QUERY_LENGTH,
  assertCanManageUser,
  getStats,
  listUsers,
  changeRole,
  setStatus,
};
