const { ROLES } = require('./roles');

// Constantes de los grupos (equipos). Úsalas siempre desde aquí, nunca escritas a mano
// (el frontend tendrá las mismas en src/constants/groups.js).
// No requiere ningún modelo para evitar dependencias circulares (los modelos la importan).
// La regla de permisos vive en groups.service.js (getGroupPermissions).

// Valores del enum user_groups.type. El tipo NO se puede cambiar después de crear el grupo.
const GROUP_TYPES = Object.freeze({
  WORK: 'work', // Trabajo: lo crea cualquier rol
  CLASS: 'class', // Clase: solo Docente y Administrador
});

// Cómo se muestra cada tipo en español
const GROUP_TYPE_LABELS = Object.freeze({
  [GROUP_TYPES.WORK]: 'Trabajo',
  [GROUP_TYPES.CLASS]: 'Clase',
});

// Valores del enum group_members.role
const GROUP_ROLES = Object.freeze({
  ADMIN: 'admin',
  MEMBER: 'member',
});

// Valores del enum group_members.status (pending = solicitud de ingreso a un grupo privado)
const MEMBER_STATUS = Object.freeze({
  PENDING: 'pending',
  ACTIVE: 'active',
});

// Roles de la plataforma que pueden crear grupos de Clase
const CLASS_CREATOR_ROLES = Object.freeze([ROLES.DOCENTE, ROLES.ADMINISTRADOR]);

// Roles de la plataforma que, siendo admins de un grupo, pueden crear sus eventos (el Administrador de la
// plataforma puede en cualquier grupo). Un Alumno nunca crea eventos, aunque sea admin del grupo.
const EVENT_CREATOR_ROLES = Object.freeze([ROLES.DOCENTE, ROLES.ADMINISTRATIVO]);

// Privacidad por defecto al crear, si el creador no la elige: Clase → privado, Trabajo → público
const DEFAULT_PRIVACY = Object.freeze({
  [GROUP_TYPES.WORK]: false,
  [GROUP_TYPES.CLASS]: true,
});

const MIN_GROUP_NAME = 3;
const MAX_GROUP_NAME = 150;
const MAX_GROUP_DESCRIPTION = 1000;
const MAX_GROUP_SEARCH = 100;

// Eventos de Socket.IO de los grupos
const GROUP_EVENTS = Object.freeze({
  // servidor → el usuario que ya no es miembro: { group_id, group_name, reason }
  REMOVED: 'group:removed',
  // servidor → sala group:<id>: { message, group_id, client_id }
  MESSAGE_NEW: 'group:message:new',
  // servidor → sala group:<id>: { group_id, message_id } (moderación desde los reportes)
  MESSAGE_DELETED: 'group:message:deleted',
  // servidor → usuario: { unread_count } (cuántos de sus grupos tienen mensajes sin leer)
  UNREAD_COUNT: 'group:unread-count',
});

// Por qué alguien dejó de ser miembro (campo reason de group:removed)
const GROUP_REMOVED_REASONS = Object.freeze({
  REMOVED: 'removed', // un admin lo expulsó
  LEFT: 'left', // salió por su cuenta (para sus otras pestañas)
  DELETED: 'deleted', // se borró el grupo
});

function toId(value, label) {
  const id = Number(value);
  if (!Number.isInteger(id)) throw new Error(`${label} inválido (${value})`);
  return id;
}

// Condición SQL "¿userId es miembro ACTIVO del grupo de groupColumn?", para usarla dentro de otras consultas
// sin una consulta extra por fila (posts de grupo, lista de grupos). Es la versión SQL de is_member de
// getGroupPermissions (groups.service.js). groupColumn: referencia SQL escrita en el código (ej. '"Post"."group_id"').
function activeMemberSql(groupColumn, userId) {
  const me = toId(userId, 'activeMemberSql: userId');
  return `EXISTS (SELECT 1 FROM group_members AS gm_active WHERE gm_active.group_id = ${groupColumn}
    AND gm_active.user_id = ${me} AND gm_active.status = '${MEMBER_STATUS.ACTIVE}')`;
}

// Sala de Socket.IO de un grupo: la comparten todos los sockets de sus miembros activos
const groupRoom = (groupId) => `group:${groupId}`;

module.exports = {
  GROUP_TYPES,
  GROUP_TYPE_LABELS,
  GROUP_ROLES,
  MEMBER_STATUS,
  CLASS_CREATOR_ROLES,
  EVENT_CREATOR_ROLES,
  DEFAULT_PRIVACY,
  MIN_GROUP_NAME,
  MAX_GROUP_NAME,
  MAX_GROUP_DESCRIPTION,
  MAX_GROUP_SEARCH,
  GROUP_EVENTS,
  GROUP_REMOVED_REASONS,
  activeMemberSql,
  groupRoom,
};
