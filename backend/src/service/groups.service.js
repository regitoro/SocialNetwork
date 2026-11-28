const { Op, QueryTypes } = require('sequelize');
const sequelize = require('../libs/sequelize');
const { UserGroup, GroupMember, GroupMessage, User, Post, PostImage, SchoolEvent } = require('../models');
const { HttpError } = require('../libs/errors');
const { ROLES } = require('../libs/roles');
const {
  GROUP_TYPES,
  GROUP_ROLES,
  MEMBER_STATUS,
  CLASS_CREATOR_ROLES,
  DEFAULT_PRIVACY,
  GROUP_EVENTS,
  GROUP_REMOVED_REASONS,
  activeMemberSql,
  groupRoom,
} = require('../libs/groups');
const { NOTIFICATION_TYPES, GROUP_NOTIFICATION_TYPES, POST_NOTIFICATION_TYPES } = require('../libs/notificationTypes');
const { formatChatMessage } = require('../libs/chat');
const { emitToUser, emitToRoom, addUserToRoom, removeUserFromRoom, closeRoom, runAfterCommit } = require('../libs/socket');
const mediaService = require('./media.service');
const notificationsService = require('./notifications.service');
const moderationService = require('./moderation.service');
const { MODERATION_CONTENT_TYPES } = require('../libs/moderation');

// Se requiere dentro de las funciones (y no arriba) para evitar una dependencia circular: posts.service
// usa loadGroupContext (publicaciones de grupo) y users.service requiere posts.service.
const usersService = () => require('./users.service');

// Grupos (equipos) de Trabajo o de Clase. TODAS las reglas de permisos salen de getGroupPermissions (y de
// canRemoveMember para expulsar o rechazar). Las reglas están explicadas en CLAUDE.md ("Permisos por rol" y
// "Grupos / Equipos").
// Eventos del grupo: calendar.service usa permissions.can_create_events y can_view_content.

const DEFAULT_PAGE_SIZE = 20;
const MAX_PAGE_SIZE = 50;
const DEFAULT_MESSAGES_PAGE = 30;
const MAX_MESSAGES_PAGE = 50;

// ?scope= de GET /groups
const LIST_SCOPES = Object.freeze({
  MINE: 'mine', // mis grupos activos, por actividad reciente
  DISCOVER: 'discover', // todos los demás (también los privados), del más nuevo al más viejo
});

const isPlatformAdmin = (user) => user.role === ROLES.ADMINISTRADOR;

// --- Permisos (la ÚNICA regla del dominio) ---

// Qué puede hacer user en group. membership: SU fila de group_members ({ status, role }) o null.
// - Admin principal (created_by): edita y borra el grupo, nombra y quita admins; no puede salir.
// - Admins (incluido el principal): son los ÚNICOS que publican, gestionan miembros (agregar, aprobar, rechazar
//   y expulsar a miembros normales) y borran publicaciones del grupo.
// - Miembros normales: ven el contenido, dan like, comentan y usan el chat, pero no publican.
// - Administrador de la plataforma: todo lo anterior en cualquier grupo, y ve publicaciones y eventos aunque no
//   sea miembro (como moderador), pero SIN chat y sin publicar.
// - Eventos: cualquier admin del grupo (sin importar su rol en la plataforma) o el Administrador de la plataforma.
//   Un miembro normal no los crea, aunque sea Docente o Administrativo.
function getGroupPermissions(user, group, membership) {
  const platformAdmin = isPlatformAdmin(user);
  const isMember = membership?.status === MEMBER_STATUS.ACTIVE;
  const isAdmin = isMember && membership.role === GROUP_ROLES.ADMIN;
  const isOwner = isMember && group.created_by === user.id;
  return {
    is_member: isMember,
    is_admin: isAdmin,
    is_owner: isOwner,
    is_platform_admin: platformAdmin,
    can_view_content: isMember || platformAdmin,
    can_view_chat: isMember,
    can_post: isAdmin, // solo los admins del grupo publican; los miembros dan like, comentan y chatean
    can_edit_group: isOwner || platformAdmin,
    can_delete_group: isOwner || platformAdmin,
    can_manage_members: isAdmin || platformAdmin,
    can_manage_admins: isOwner || platformAdmin,
    can_create_events: isAdmin || platformAdmin,
    can_leave: isMember && !isOwner,
  };
}

// ¿user puede quitar la fila target (expulsar a un miembro o rechazar una solicitud)?
// membership: la fila de user en ese grupo (o null).
// - Al admin principal no lo quita nadie. A uno mismo tampoco (para eso están "salir" y "cancelar solicitud").
// - Solicitudes y miembros normales: quien gestiona miembros. Otros admins: solo quien gestiona admins
//   (admin principal o Administrador de la plataforma).
function canRemoveMember(user, group, target, membership) {
  const permissions = getGroupPermissions(user, group, membership);
  if (target.user_id === group.created_by) return false;
  if (target.user_id === user.id) return false;
  if (target.status === MEMBER_STATUS.ACTIVE && target.role === GROUP_ROLES.ADMIN) {
    return permissions.can_manage_admins;
  }
  return permissions.can_manage_members;
}

// Grupo + la fila de user + sus permisos. 404 si el grupo no existe.
async function loadGroupContext(user, groupId, { transaction } = {}) {
  const group = await UserGroup.findByPk(groupId, { transaction });
  if (!group) {
    throw new HttpError(404, 'Grupo no encontrado');
  }
  const membership = await GroupMember.findOne({ where: { group_id: groupId, user_id: user.id }, transaction });
  return { group, membership, permissions: getGroupPermissions(user, group, membership) };
}

// --- Consultas reutilizables ---

const ACTIVE = sequelize.escape(MEMBER_STATUS.ACTIVE);

// Actividad reciente de un grupo (para ordenar "Mis grupos"): lo más nuevo entre su creación, su último mensaje
// y su última publicación. GREATEST ignora los NULL (grupo sin mensajes o sin publicaciones).
// alias: referencia SQL de la tabla user_groups escrita en el código ('"UserGroup"' o el alias de una subconsulta)
const activitySql = (alias) => `GREATEST(
  ${alias}."created_at",
  (SELECT MAX(m.created_at) FROM group_messages AS m WHERE m.group_id = ${alias}."id"),
  (SELECT MAX(p.created_at) FROM posts AS p WHERE p.group_id = ${alias}."id")
)`;


// Datos calculados en la MISMA consulta del grupo (subconsultas), sin una consulta extra por grupo (N+1).
// "UserGroup" es el alias que Sequelize le da a la tabla user_groups en el SQL generado.
// - members_count: miembros activos con cuenta activa.
// - my_membership: { status, role } de userId, o null.
// - unread_count: mensajes de otros posteriores a last_read_at (solo si es miembro activo; si no, 0).
function groupAttributes(userId) {
  const me = sequelize.escape(userId);
  return {
    include: [
      [
        sequelize.literal(`(
          SELECT COUNT(*)::int FROM group_members AS gm JOIN users AS u ON u.id = gm.user_id
          WHERE gm.group_id = "UserGroup"."id" AND gm.status = ${ACTIVE} AND u.is_active = true
        )`),
        'members_count',
      ],
      [
        sequelize.literal(`(
          SELECT json_build_object('status', gm.status, 'role', gm.role) FROM group_members AS gm
          WHERE gm.group_id = "UserGroup"."id" AND gm.user_id = ${me}
        )`),
        'my_membership',
      ],
      [
        sequelize.literal(`(
          SELECT COUNT(*)::int FROM group_messages AS m
          JOIN group_members AS gm ON gm.group_id = m.group_id AND gm.user_id = ${me} AND gm.status = ${ACTIVE}
          WHERE m.group_id = "UserGroup"."id" AND m.user_id <> ${me}
            AND (gm.last_read_at IS NULL OR m.created_at > gm.last_read_at)
        )`),
        'unread_count',
      ],
    ],
  };
}

const ownerInclude = () => ({
  model: User,
  as: 'owner',
  attributes: ['id', 'username', 'full_name'],
  include: usersService().userIncludes(),
});

function pageSize(limit, def = DEFAULT_PAGE_SIZE, max = MAX_PAGE_SIZE) {
  return Math.min(limit || def, max);
}

// Se pide un registro de más para saber si hay otra página sin hacer un COUNT
function paginate(rows, limit) {
  const hasMore = rows.length > limit;
  const page = hasMore ? rows.slice(0, limit) : rows;
  return { page, nextCursor: hasMore ? page[page.length - 1].id : null };
}

// --- Formatos de respuesta (únicos) ---

// Grupo cargado con groupAttributes y ownerInclude. withUnread: solo "Mis grupos" y el detalle llevan unread_count.
function formatGroup(g, { withUnread = false } = {}) {
  const my = g.get('my_membership');
  return {
    id: g.id,
    name: g.name,
    description: g.description,
    type: g.type,
    is_private: g.is_private,
    members_count: g.get('members_count'),
    owner: usersService().formatUserSummary(g.owner),
    my_status: my?.status ?? null,
    my_role: my?.role ?? null,
    ...(withUnread ? { unread_count: g.get('unread_count') } : {}),
    created_at: g.createdAt,
  };
}

// Fila de group_members con su usuario (rol y avatar). Calcula lo que viewer puede hacer con ella.
// group y myMembership: el grupo y la fila de viewer (para canRemoveMember y can_manage_admins).
function formatMember(row, viewer, group, myMembership) {
  const isOwner = row.user_id === group.created_by;
  const permissions = getGroupPermissions(viewer, group, myMembership);
  return {
    user: usersService().formatUserSummary(row.user),
    role: row.role,
    status: row.status,
    is_owner: isOwner,
    created_at: row.createdAt, // fecha de la solicitud o del ingreso
    can_remove: canRemoveMember(viewer, group, row, myMembership),
    can_change_role: permissions.can_manage_admins && row.status === MEMBER_STATUS.ACTIVE && !isOwner,
  };
}

// --- Lectura ---

// GET /groups. scope: mine | discover. q: búsqueda en nombre y descripción. type: work | class.
// → { groups, nextCursor }
// - mine: de la actividad más reciente a la más vieja; el cursor es el id del último grupo recibido y se siguen
//   los que van DESPUÉS de él en el orden (actividad, id) descendente.
// - discover: los grupos donde NO soy miembro activo (incluye privados y donde tengo una solicitud pendiente),
//   del más nuevo al más viejo (id < cursor).
async function getGroups(user, { scope = LIST_SCOPES.MINE, q, type, cursor, limit } = {}) {
  const size = pageSize(limit);
  const mine = scope === LIST_SCOPES.MINE;
  const memberSql = activeMemberSql('"UserGroup"."id"', user.id);
  const conditions = [sequelize.literal(mine ? memberSql : `NOT ${memberSql}`)];
  if (type) conditions.push({ type });
  if (q) {
    const pattern = `%${usersService().escapeLike(q)}%`;
    conditions.push({ [Op.or]: [{ name: { [Op.iLike]: pattern } }, { description: { [Op.iLike]: pattern } }] });
  }

  let order;
  if (mine) {
    order = [[sequelize.literal(activitySql('"UserGroup"')), 'DESC'], ['id', 'DESC']];
    if (cursor) {
      conditions.push(
        sequelize.literal(
          `(${activitySql('"UserGroup"')}, "UserGroup"."id") < (SELECT ${activitySql('cg')}, cg.id FROM user_groups AS cg WHERE cg.id = ${sequelize.escape(cursor)})`
        )
      );
    }
  } else {
    order = [['id', 'DESC']];
    if (cursor) conditions.push({ id: { [Op.lt]: cursor } });
  }

  const rows = await UserGroup.findAll({
    where: { [Op.and]: conditions },
    attributes: groupAttributes(user.id),
    include: [ownerInclude()],
    order,
    limit: size + 1,
    subQuery: false,
  });
  const { page, nextCursor } = paginate(rows, size);
  return { groups: page.map((g) => formatGroup(g, { withUnread: mine })), nextCursor };
}

// GET /groups/:id → { group, permissions }. La información básica la ve cualquier usuario con sesión (también
// de los privados, para poder pedir entrar); el contenido se revisa con permissions en cada endpoint.
// Una sola consulta: los permisos se calculan con my_membership.
async function getGroup(user, groupId) {
  const row = await UserGroup.findByPk(groupId, { attributes: groupAttributes(user.id), include: [ownerInclude()] });
  if (!row) {
    throw new HttpError(404, 'Grupo no encontrado');
  }
  return {
    group: formatGroup(row, { withUnread: true }),
    permissions: getGroupPermissions(user, row, row.get('my_membership')),
  };
}

// GET /groups/:id/members?status= → { members }
// - active: la ven quienes ven el contenido (miembros activos y el Administrador de la plataforma). Primero el
//   admin principal, luego los admins y después los demás, en orden alfabético.
// - pending (solicitudes): solo quienes gestionan miembros, de la más vieja a la más nueva.
// Sin paginación: un grupo tiene pocas decenas de miembros. No se listan cuentas suspendidas.
async function getMembers(user, groupId, status = MEMBER_STATUS.ACTIVE) {
  const { group, membership, permissions } = await loadGroupContext(user, groupId);
  const pending = status === MEMBER_STATUS.PENDING;
  if (pending ? !permissions.can_manage_members : !permissions.can_view_content) {
    throw new HttpError(403, 'No tienes permiso para ver esta lista');
  }
  const rows = await findMemberRows(group, { status });
  return { members: rows.map((row) => formatMember(row, user, group, membership)) };
}

// Filas de group_members del grupo con su usuario activo (rol y avatar), en el orden de la lista
function findMemberRows(group, { status, userId } = {}) {
  const where = { group_id: group.id, '$user.is_active$': true };
  if (status) where.status = status;
  if (userId) where.user_id = userId;
  const ownerFirst = sequelize.literal(
    `CASE WHEN "GroupMember"."user_id" = ${sequelize.escape(group.created_by)} THEN 0
      WHEN "GroupMember"."role" = ${sequelize.escape(GROUP_ROLES.ADMIN)} THEN 1 ELSE 2 END`
  );
  return GroupMember.findAll({
    where,
    include: [{ model: User, as: 'user', attributes: ['id', 'username', 'full_name', 'is_active'], include: usersService().userIncludes() }],
    order:
      status === MEMBER_STATUS.PENDING
        ? [['created_at', 'ASC'], ['id', 'ASC']]
        : [[ownerFirst, 'ASC'], [{ model: User, as: 'user' }, 'username', 'ASC']],
  });
}

// Un miembro ya formateado (respuesta de agregar, aprobar y cambiar rol)
async function getFormattedMember(viewer, groupId, userId) {
  const { group, membership } = await loadGroupContext(viewer, groupId);
  const [row] = await findMemberRows(group, { userId });
  if (!row) {
    throw new HttpError(404, 'Miembro no encontrado');
  }
  return formatMember(row, viewer, group, membership);
}

// --- Crear, editar y borrar el grupo ---

// data ya validada por el controller: { name, description, type, is_private? }.
// Grupo de Clase: solo Docente y Administrador. Sin is_private se usa el valor por defecto del tipo.
// En una transacción: el grupo y la membresía del creador como admin activo.
async function createGroup(user, { name, description, type = GROUP_TYPES.WORK, is_private }) {
  if (type === GROUP_TYPES.CLASS && !CLASS_CREATOR_ROLES.includes(user.role)) {
    throw new HttpError(403, `Solo ${CLASS_CREATOR_ROLES.join(' y ')} pueden crear grupos de Clase`);
  }
  const groupId = await sequelize.transaction(async (transaction) => {
    const group = await UserGroup.create(
      { name, description, type, is_private: is_private ?? DEFAULT_PRIVACY[type], created_by: user.id },
      { transaction }
    );
    await GroupMember.create(
      {
        group_id: group.id,
        user_id: user.id,
        role: GROUP_ROLES.ADMIN,
        status: MEMBER_STATUS.ACTIVE,
        last_read_at: new Date(),
      },
      { transaction }
    );
    runAfterCommit(transaction, () => addUserToRoom(user.id, groupRoom(group.id)));
    return group.id;
  });
  return getGroup(user, groupId);
}

// changes: { name?, description?, is_private? } ya validados (el tipo nunca cambia).
// Solo el admin principal o el Administrador de la plataforma. Privado → público aprueba las solicitudes pendientes;
// público → privado no saca a nadie.
async function updateGroup(user, groupId, changes) {
  const { group, permissions } = await loadGroupContext(user, groupId);
  if (!permissions.can_edit_group) {
    throw new HttpError(403, 'Solo el admin principal puede editar el grupo');
  }
  await sequelize.transaction(async (transaction) => {
    const becomesPublic = group.is_private && changes.is_private === false;
    await group.update(changes, { transaction });
    if (becomesPublic) await approveAllPending(user, group, transaction);
  });
  return getGroup(user, groupId);
}

// Aprueba TODAS las solicitudes pendientes (el grupo pasó a público): un UPDATE, quita sus avisos de solicitud y
// avisa a cada uno con group_join_accepted (notifyMany: un solo INSERT).
async function approveAllPending(actor, group, transaction) {
  const pending = await GroupMember.findAll({
    where: { group_id: group.id, status: MEMBER_STATUS.PENDING },
    attributes: ['id', 'user_id'],
    transaction,
  });
  if (pending.length === 0) return;

  const userIds = pending.map((row) => row.user_id);
  await GroupMember.update(
    { status: MEMBER_STATUS.ACTIVE, last_read_at: new Date() },
    { where: { id: pending.map((row) => row.id) }, transaction }
  );
  await notificationsService.removeNotificationsByActor(
    { actorIds: userIds, types: [NOTIFICATION_TYPES.GROUP_JOIN_REQUEST], referenceId: group.id },
    { transaction }
  );
  await notificationsService.notifyMany(
    userIds,
    { actorId: actor.id, type: NOTIFICATION_TYPES.GROUP_JOIN_ACCEPTED, referenceId: group.id },
    { transaction }
  );
  runAfterCommit(transaction, () => userIds.forEach((id) => addUserToRoom(id, groupRoom(group.id))));
}

// Borra el grupo: en cascada sus miembros, mensajes, eventos y publicaciones (con sus likes, comentarios y
// post_images). Las notificaciones no tienen FK (reference_id): se quitan a mano las del grupo, las de sus eventos
// y las de likes y comentarios de sus publicaciones. Después se limpian las imágenes que ya nadie usa. Avisa a los miembros con group:removed.
async function deleteGroup(user, groupId) {
  const { group, permissions } = await loadGroupContext(user, groupId);
  if (!permissions.can_delete_group) {
    throw new HttpError(403, 'Solo el admin principal puede borrar el grupo');
  }

  const postIds = (await Post.findAll({ where: { group_id: group.id }, attributes: ['id'], raw: true })).map(
    (row) => row.id
  );
  const imageIds =
    postIds.length === 0
      ? []
      : (await PostImage.findAll({ where: { post_id: postIds }, attributes: ['image_id'], raw: true })).map(
          (row) => row.image_id
        );

  const memberIds = await findActiveMemberIds(group.id);
  const eventIds = (await SchoolEvent.findAll({ where: { group_id: group.id }, attributes: ['id'], raw: true })).map(
    (row) => row.id
  );

  await sequelize.transaction(async (transaction) => {
    await notificationsService.removeManyByReference(
      { types: GROUP_NOTIFICATION_TYPES, referenceId: group.id },
      { transaction }
    );
    if (eventIds.length > 0) {
      await notificationsService.removeNotificationsByReference(
        { types: [NOTIFICATION_TYPES.EVENT], referenceId: eventIds },
        { transaction }
      );
    }
    if (postIds.length > 0) {
      await notificationsService.removeNotificationsByReference(
        { types: POST_NOTIFICATION_TYPES, referenceId: postIds },
        { transaction }
      );
    }
    await group.destroy({ transaction });
    runAfterCommit(transaction, () => {
      const room = groupRoom(group.id);
      emitToRoom(room, GROUP_EVENTS.REMOVED, {
        group_id: group.id,
        group_name: group.name,
        reason: GROUP_REMOVED_REASONS.DELETED,
      });
      closeRoom(room);
      // Sus mensajes sin leer ya no cuentan
      return emitUnreadCounts(memberIds);
    });
  });

  // El grupo ya se borró: si limpiar las imágenes falla, se registra pero la respuesta sigue siendo éxito
  try {
    await mediaService.deleteImagesIfUnused(imageIds);
  } catch (error) {
    console.error(`No se pudieron limpiar las imágenes del grupo ${groupId}:`, error);
  }
}

// --- Entrar y salir ---

// ids de los admins activos (con cuenta activa) del grupo: a ellos les llegan las solicitudes de ingreso
async function findAdminIds(groupId, transaction) {
  const rows = await GroupMember.findAll({
    where: { group_id: groupId, role: GROUP_ROLES.ADMIN, status: MEMBER_STATUS.ACTIVE, '$user.is_active$': true },
    attributes: ['user_id'],
    include: [{ model: User, as: 'user', attributes: [] }],
    transaction,
  });
  return rows.map((row) => row.user_id);
}

// Un usuario dejó de ser miembro (expulsado o salió): sale de la sala del grupo, sus pestañas reciben
// group:removed y su contador de grupos con mensajes sin leer (los de ese grupo ya no cuentan)
function afterLeaving(userId, group, reason) {
  emitToUser(userId, GROUP_EVENTS.REMOVED, { group_id: group.id, group_name: group.name, reason });
  removeUserFromRoom(userId, groupRoom(group.id));
  emitUnreadCounts([userId]).catch((error) => console.error('No se pudo emitir el contador de grupos:', error));
}

// POST /groups/:id/join. Grupo público → miembro activo. Privado → solicitud pendiente y aviso a los admins.
// El Administrador de la plataforma entra directo también a los privados (ya puede gestionar sus miembros).
// → { group, permissions }
async function joinGroup(user, groupId) {
  await sequelize.transaction(async (transaction) => {
    const { group, membership } = await loadGroupContext(user, groupId, { transaction });
    if (membership?.status === MEMBER_STATUS.ACTIVE) {
      throw new HttpError(409, 'Ya eres miembro de este grupo');
    }
    if (membership?.status === MEMBER_STATUS.PENDING) {
      throw new HttpError(409, 'Ya enviaste una solicitud para unirte a este grupo');
    }

    const direct = !group.is_private || isPlatformAdmin(user);
    await GroupMember.create(
      {
        group_id: group.id,
        user_id: user.id,
        role: GROUP_ROLES.MEMBER,
        status: direct ? MEMBER_STATUS.ACTIVE : MEMBER_STATUS.PENDING,
        last_read_at: direct ? new Date() : null,
      },
      { transaction }
    );
    if (direct) {
      runAfterCommit(transaction, () => addUserToRoom(user.id, groupRoom(group.id)));
    } else {
      await notificationsService.notifyMany(
        await findAdminIds(group.id, transaction),
        { actorId: user.id, type: NOTIFICATION_TYPES.GROUP_JOIN_REQUEST, referenceId: group.id },
        { transaction }
      );
    }
  });
  return getGroup(user, groupId);
}

// DELETE /groups/:id/join: cancela MI solicitud pendiente y quita su aviso a los admins → { group, permissions }
async function cancelJoinRequest(user, groupId) {
  await sequelize.transaction(async (transaction) => {
    const { group, membership } = await loadGroupContext(user, groupId, { transaction });
    if (membership?.status !== MEMBER_STATUS.PENDING) {
      throw new HttpError(404, 'No tienes una solicitud pendiente en este grupo');
    }
    await membership.destroy({ transaction });
    await notificationsService.removeNotificationsByActor(
      { actorIds: user.id, types: [NOTIFICATION_TYPES.GROUP_JOIN_REQUEST], referenceId: group.id },
      { transaction }
    );
  });
  return getGroup(user, groupId);
}

// POST /groups/:id/leave. El admin principal no puede salir (sí puede borrar el grupo) → { group, permissions }
async function leaveGroup(user, groupId) {
  const { group, membership, permissions } = await loadGroupContext(user, groupId);
  if (!permissions.is_member) {
    throw new HttpError(400, 'No eres miembro de este grupo');
  }
  if (!permissions.can_leave) {
    throw new HttpError(400, 'El admin principal no puede salir del grupo; si quieres, puedes borrarlo');
  }
  await membership.destroy();
  afterLeaving(user.id, group, GROUP_REMOVED_REASONS.LEFT);
  return getGroup(user, groupId);
}

// --- Gestión de miembros (admins del grupo y Administrador de la plataforma) ---

// POST /groups/:id/members { user_id }: agrega directamente (público o privado). Si tenía una solicitud pendiente,
// la activa. Avisa con group_invite. No se puede agregar a una cuenta suspendida (404, como si no existiera).
// → member
async function addMember(actor, groupId, userId) {
  await sequelize.transaction(async (transaction) => {
    const { group, permissions } = await loadGroupContext(actor, groupId, { transaction });
    if (!permissions.can_manage_members) {
      throw new HttpError(403, 'Solo los admins del grupo pueden agregar miembros');
    }
    const target = await User.findOne({
      where: { id: userId, is_active: true, is_approved: true },
      attributes: ['id'],
      transaction,
    });
    if (!target) {
      throw new HttpError(404, 'Usuario no encontrado');
    }

    const existing = await GroupMember.findOne({ where: { group_id: group.id, user_id: userId }, transaction });
    if (existing?.status === MEMBER_STATUS.ACTIVE) {
      throw new HttpError(409, 'Ese usuario ya es miembro del grupo');
    }
    if (existing) {
      await activatePending(existing, transaction);
    } else {
      await GroupMember.create(
        { group_id: group.id, user_id: userId, status: MEMBER_STATUS.ACTIVE, last_read_at: new Date() },
        { transaction }
      );
    }
    await notificationsService.notify(
      { userId, actorId: actor.id, type: NOTIFICATION_TYPES.GROUP_INVITE, referenceId: group.id },
      { transaction }
    );
    runAfterCommit(transaction, () => addUserToRoom(userId, groupRoom(group.id)));
  });
  return getFormattedMember(actor, groupId, userId);
}

// Convierte una solicitud pendiente en membresía activa y quita su aviso a los admins
async function activatePending(row, transaction) {
  await row.update({ status: MEMBER_STATUS.ACTIVE, last_read_at: new Date() }, { transaction });
  await notificationsService.removeNotificationsByActor(
    { actorIds: row.user_id, types: [NOTIFICATION_TYPES.GROUP_JOIN_REQUEST], referenceId: row.group_id },
    { transaction }
  );
}

// POST /groups/:id/members/:userId/approve: aprueba la solicitud y avisa con group_join_accepted → member
async function approveRequest(actor, groupId, userId) {
  await sequelize.transaction(async (transaction) => {
    const { group, permissions } = await loadGroupContext(actor, groupId, { transaction });
    if (!permissions.can_manage_members) {
      throw new HttpError(403, 'Solo los admins del grupo pueden aprobar solicitudes');
    }
    const request = await GroupMember.findOne({
      where: { group_id: group.id, user_id: userId, status: MEMBER_STATUS.PENDING },
      transaction,
    });
    if (!request) {
      throw new HttpError(404, 'Solicitud no encontrada');
    }
    await activatePending(request, transaction);
    await notificationsService.notify(
      { userId, actorId: actor.id, type: NOTIFICATION_TYPES.GROUP_JOIN_ACCEPTED, referenceId: group.id },
      { transaction }
    );
    runAfterCommit(transaction, () => addUserToRoom(userId, groupRoom(group.id)));
  });
  return getFormattedMember(actor, groupId, userId);
}

// DELETE /groups/:id/members/:userId: rechaza una solicitud o expulsa a un miembro (según canRemoveMember)
async function removeMember(actor, groupId, userId) {
  await sequelize.transaction(async (transaction) => {
    const { group, membership } = await loadGroupContext(actor, groupId, { transaction });
    const target = await GroupMember.findOne({ where: { group_id: group.id, user_id: userId }, transaction });
    if (!target) {
      throw new HttpError(404, 'Miembro no encontrado');
    }
    if (target.user_id === group.created_by) {
      throw new HttpError(403, 'Nadie puede expulsar al admin principal del grupo');
    }
    if (target.user_id === actor.id) {
      throw new HttpError(400, 'Para salir del grupo usa la opción "Salir"');
    }
    if (!canRemoveMember(actor, group, target, membership)) {
      throw new HttpError(403, 'No tienes permiso para quitar a este miembro');
    }

    await target.destroy({ transaction });
    if (target.status === MEMBER_STATUS.PENDING) {
      await notificationsService.removeNotificationsByActor(
        { actorIds: userId, types: [NOTIFICATION_TYPES.GROUP_JOIN_REQUEST], referenceId: group.id },
        { transaction }
      );
    } else {
      runAfterCommit(transaction, () => afterLeaving(userId, group, GROUP_REMOVED_REASONS.REMOVED));
    }
  });
}

// PATCH /groups/:id/members/:userId/role { role }: nombra o quita admins. Solo el admin principal o el
// Administrador de la plataforma. Al admin principal no se le cambia el rol. → member
async function setMemberRole(actor, groupId, userId, role) {
  const { group, permissions } = await loadGroupContext(actor, groupId);
  if (!permissions.can_manage_admins) {
    throw new HttpError(403, 'Solo el admin principal puede nombrar o quitar admins');
  }
  if (userId === group.created_by) {
    throw new HttpError(400, 'No se puede cambiar el rol del admin principal');
  }
  const target = await GroupMember.findOne({
    where: { group_id: group.id, user_id: userId, status: MEMBER_STATUS.ACTIVE },
  });
  if (!target) {
    throw new HttpError(404, 'Miembro no encontrado');
  }
  await target.update({ role });
  return getFormattedMember(actor, groupId, userId);
}

// --- Chat del grupo (solo miembros activos: can_view_chat, también para el Administrador de la plataforma) ---
// Mismo patrón que el chat privado: los mensajes se ENVÍAN por la API y llegan por socket (group:message:new a la
// sala group:<id>), con client_id para el envío optimista. No crean notificaciones: los no leídos se cuentan con
// group_members.last_read_at.

const senderInclude = () => ({
  model: User,
  as: 'sender',
  attributes: ['id', 'username', 'full_name'],
  include: usersService().userIncludes(),
});

// Formato único de un mensaje de grupo: los campos comunes del chat + el grupo y el remitente (con avatar)
function formatGroupMessage(m) {
  return {
    ...formatChatMessage(m, m.user_id),
    group_id: m.group_id,
    sender: usersService().formatUserSummary(m.sender),
  };
}

// 404 si user no puede ver el chat (no es miembro activo; el Administrador de la plataforma tampoco lo ve si no es
// miembro, igual que en el chat privado)
async function assertCanViewChat(user, groupId) {
  const context = await loadGroupContext(user, groupId);
  if (!context.permissions.can_view_chat) {
    throw new HttpError(404, 'Grupo no encontrado');
  }
  return context;
}

// ids de los miembros activos de un grupo (menos exceptId)
async function findActiveMemberIds(groupId, exceptId = null) {
  const rows = await GroupMember.findAll({
    where: { group_id: groupId, status: MEMBER_STATUS.ACTIVE, ...(exceptId ? { user_id: { [Op.ne]: exceptId } } : {}) },
    attributes: ['user_id'],
    raw: true,
  });
  return rows.map((row) => row.user_id);
}

// Cuántos grupos con mensajes sin leer tiene CADA usuario de userIds, en UNA sola consulta → Map(userId → count).
// Sin leer = mensaje de otro, posterior a su last_read_at, en un grupo donde es miembro activo.
async function countUnreadGroups(userIds) {
  const counts = new Map(userIds.map((id) => [id, 0]));
  if (userIds.length === 0) return counts;
  const rows = await sequelize.query(
    `SELECT u.user_id, COUNT(DISTINCT m.group_id)::int AS unread_count
     FROM unnest(ARRAY[:userIds]::int[]) AS u(user_id)
     JOIN group_members AS gm ON gm.user_id = u.user_id AND gm.status = :active
     JOIN group_messages AS m ON m.group_id = gm.group_id AND m.user_id <> u.user_id
       AND (gm.last_read_at IS NULL OR m.created_at > gm.last_read_at)
     GROUP BY u.user_id`,
    { replacements: { userIds, active: MEMBER_STATUS.ACTIVE }, type: QueryTypes.SELECT }
  );
  rows.forEach((row) => counts.set(row.user_id, row.unread_count));
  return counts;
}

// GET /groups/unread-count → { unread_count } (grupos con mensajes sin leer; contador del menú)
async function getUnreadCount(user) {
  return { unread_count: (await countUnreadGroups([user.id])).get(user.id) };
}

// Emite group:unread-count a cada usuario con SU contador (una sola consulta para todos)
async function emitUnreadCounts(userIds) {
  const counts = await countUnreadGroups(userIds);
  counts.forEach((unread_count, userId) => emitToUser(userId, GROUP_EVENTS.UNREAD_COUNT, { unread_count }));
  return counts;
}

// Historial hacia ATRÁS: del más nuevo al más viejo (id < cursor). El frontend los invierte para mostrarlos.
async function getMessages(user, groupId, { cursor, limit } = {}) {
  await assertCanViewChat(user, groupId);
  const size = pageSize(limit, DEFAULT_MESSAGES_PAGE, MAX_MESSAGES_PAGE);
  const where = { group_id: groupId };
  if (cursor) where.id = { [Op.lt]: cursor };

  const rows = await GroupMessage.findAll({ where, include: [senderInclude()], order: [['id', 'DESC']], limit: size + 1 });
  const { page, nextCursor } = paginate(rows, size);
  return { messages: page.map(formatGroupMessage), nextCursor };
}

// content ya viene validado por el controller (con trim, 1 a MAX_MESSAGE_LENGTH caracteres).
// clientId: id temporal del mensaje optimista del frontend; solo se reenvía, no se guarda.
// Emite group:message:new a la sala (también llega a las otras pestañas del remitente) y el nuevo contador de
// no leídos a los demás miembros. → { message, client_id }
async function sendMessage(user, groupId, content, clientId = null) {
  await assertCanViewChat(user, groupId);
  const created = await GroupMessage.create({ group_id: groupId, user_id: user.id, content });
  const message = formatGroupMessage(await GroupMessage.findByPk(created.id, { include: [senderInclude()] }));

  emitToRoom(groupRoom(groupId), GROUP_EVENTS.MESSAGE_NEW, { message, group_id: groupId, client_id: clientId });
  findActiveMemberIds(groupId, user.id)
    .then(emitUnreadCounts)
    .catch((error) => console.error('No se pudo emitir el contador de grupos:', error));
  return { message, client_id: clientId };
}

// PATCH /groups/:id/read: last_read_at = ahora. Avisa a userId su nuevo contador (para sus otras pestañas).
// → { unread_count }
async function markAsRead(user, groupId) {
  const { membership } = await assertCanViewChat(user, groupId);
  await membership.update({ last_read_at: new Date() });
  const counts = await emitUnreadCounts([user.id]);
  return { unread_count: counts.get(user.id) };
}

// Un mensaje de grupo si user es miembro activo de ese grupo; si no (o no existe), 404.
// La usa reports.service: solo los miembros reportan mensajes del grupo.
async function findMemberMessage(user, messageId) {
  const message = await GroupMessage.findByPk(messageId);
  if (!message) throw new HttpError(404, 'Mensaje no encontrado');
  const { permissions } = await loadGroupContext(user, message.group_id);
  if (!permissions.can_view_chat) throw new HttpError(404, 'Mensaje no encontrado');
  return message;
}

// Borra un mensaje de grupo (moderación: solo el Administrador de la plataforma, desde los reportes).
// Avisa a la sala (group:message:deleted) y manda a los demás miembros su contador (podía estar sin leer).
// moderation: { reasonCategory, message, reportId } (obligatorio el motivo: el autor recibe content_removed)
async function deleteGroupMessage(user, messageId, moderation = {}) {
  if (!isPlatformAdmin(user)) {
    throw new HttpError(403, 'No tienes permiso para eliminar este mensaje');
  }
  const message = await GroupMessage.findByPk(messageId);
  if (!message) throw new HttpError(404, 'Mensaje no encontrado');

  const { group_id, user_id } = message;
  await sequelize.transaction(async (transaction) => {
    await moderationService.recordContentRemoval(
      user,
      { authorId: user_id, contentType: MODERATION_CONTENT_TYPES.GROUP_MESSAGE, snapshot: message.content },
      moderation,
      { transaction }
    );
    await message.destroy({ transaction });
  });
  emitToRoom(groupRoom(group_id), GROUP_EVENTS.MESSAGE_DELETED, { group_id, message_id: message.id });
  findActiveMemberIds(group_id, user_id)
    .then(emitUnreadCounts)
    .catch((error) => console.error('No se pudo emitir el contador de grupos:', error));
}

module.exports = {
  LIST_SCOPES,
  getGroupPermissions,
  canRemoveMember,
  loadGroupContext,
  getGroups,
  getGroup,
  getMembers,
  createGroup,
  updateGroup,
  deleteGroup,
  joinGroup,
  cancelJoinRequest,
  leaveGroup,
  addMember,
  approveRequest,
  removeMember,
  setMemberRole,
  findActiveMemberIds,
  getUnreadCount,
  getMessages,
  sendMessage,
  markAsRead,
  findMemberMessage,
  deleteGroupMessage,
};
