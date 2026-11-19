import { ROLES } from './roles.js'

// Mismos valores y límites que el backend (libs/groups.js). Úsalos siempre desde aquí, nunca escritos a mano.

export const GROUP_TYPES = Object.freeze({
  WORK: 'work',
  CLASS: 'class',
})

// Cómo se ve cada tipo: etiqueta, color de la insignia y explicación (para el formulario de crear)
export const GROUP_TYPE_OPTIONS = [
  {
    value: GROUP_TYPES.WORK,
    label: 'Trabajo',
    badge: 'bg-sky-100 text-sky-800',
    description: 'Para equipos y proyectos. Lo puede crear cualquier persona.',
  },
  {
    value: GROUP_TYPES.CLASS,
    label: 'Clase',
    badge: 'bg-violet-100 text-violet-800',
    description: 'Para un grupo de clase. Solo lo crean docentes y administradores.',
  },
]

export function getGroupTypeOption(value) {
  return GROUP_TYPE_OPTIONS.find((option) => option.value === value) ?? GROUP_TYPE_OPTIONS[0]
}

// Rol dentro del grupo (group_members.role) y estado de la membresía (group_members.status)
export const GROUP_ROLES = Object.freeze({ ADMIN: 'admin', MEMBER: 'member' })
export const MEMBER_STATUS = Object.freeze({ PENDING: 'pending', ACTIVE: 'active' })

// Quién puede crear grupos de Clase (el backend es quien valida)
export const CLASS_CREATOR_ROLES = Object.freeze([ROLES.DOCENTE, ROLES.ADMINISTRADOR])

// Privacidad por defecto según el tipo: Clase → privado, Trabajo → público (el creador puede cambiarla)
export const DEFAULT_PRIVACY = Object.freeze({
  [GROUP_TYPES.WORK]: false,
  [GROUP_TYPES.CLASS]: true,
})

// ?scope= de GET /groups
export const GROUP_SCOPES = Object.freeze({ MINE: 'mine', DISCOVER: 'discover' })

export const MIN_GROUP_NAME = 3
export const MAX_GROUP_NAME = 150
export const MAX_GROUP_DESCRIPTION = 1000

// Eventos de Socket.IO de los grupos
export const GROUP_EVENTS = Object.freeze({
  REMOVED: 'group:removed', // { group_id, group_name, reason } ya no eres miembro
  MESSAGE_NEW: 'group:message:new', // { message, group_id, client_id }
  MESSAGE_DELETED: 'group:message:deleted', // { group_id, message_id } (un administrador lo borró desde un reporte)
  UNREAD_COUNT: 'group:unread-count', // { unread_count } grupos con mensajes sin leer
})

// Por qué ya no eres miembro (reason de group:removed)
export const GROUP_REMOVED_REASONS = Object.freeze({
  REMOVED: 'removed', // un admin te expulsó
  LEFT: 'left', // saliste tú (desde otra pestaña)
  DELETED: 'deleted', // se borró el grupo
})

// "1 miembro" / "12 miembros"
export function membersLabel(count) {
  return `${count} ${count === 1 ? 'miembro' : 'miembros'}`
}

export const GROUPS_PATH = '/equipos'

// Ruta de un grupo. Úsala siempre en lugar de escribir la URL a mano.
export function groupPath(id) {
  return `${GROUPS_PATH}/${id}`
}
