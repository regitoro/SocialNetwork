const { HttpError } = require('./errors');
const { ROLES } = require('./roles');

// Constantes y regla de permisos de las noticias. Úsalas siempre desde aquí, nunca escritas a mano
// (el frontend tiene las mismas en src/constants/notices.js).
// No requiere ningún modelo para evitar dependencias circulares (el modelo la importa).

// Valores del enum notices.priority
const NOTICE_PRIORITIES = Object.freeze({
  LOW: 'low',
  MEDIUM: 'medium',
  HIGH: 'high',
});

// Cómo se muestra cada prioridad en español
const NOTICE_PRIORITY_LABELS = Object.freeze({
  [NOTICE_PRIORITIES.LOW]: 'Baja',
  [NOTICE_PRIORITIES.MEDIUM]: 'Media',
  [NOTICE_PRIORITIES.HIGH]: 'Alta',
});

// Roles que pueden publicar noticias (el router los usa en authorize y la regla de abajo también)
const NOTICE_PUBLISHER_ROLES = Object.freeze([ROLES.ADMINISTRADOR, ROLES.ADMINISTRATIVO]);

const MIN_NOTICE_TITLE = 3;
const MAX_NOTICE_TITLE = 200;
const MAX_NOTICE_CONTENT = 10000;
const MAX_NOTICE_SEARCH = 100;

// Días que una noticia de prioridad alta se destaca en el Feed (GET /notices/highlighted)
const HIGHLIGHT_DAYS = 3;

// ÚNICA regla de permisos de las noticias. Lanza 403 si user no puede hacerlo.
// - Sin notice (crear): solo Administrador y Administrativo.
// - Con notice (editar o borrar): un Administrador, o su autor si todavía tiene un rol que puede publicar
//   (un Administrativo al que le bajaron el rol ya no edita comunicados oficiales).
// Leer no necesita regla: cualquier usuario con sesión lee todas las noticias.
function assertCanManageNotice(user, notice = null) {
  const canPublish = NOTICE_PUBLISHER_ROLES.includes(user.role);
  const allowed = notice
    ? user.role === ROLES.ADMINISTRADOR || (canPublish && notice.user_id === user.id)
    : canPublish;
  if (!allowed) {
    throw new HttpError(403, 'No tienes permiso para realizar esta acción');
  }
}

module.exports = {
  NOTICE_PRIORITIES,
  NOTICE_PRIORITY_LABELS,
  NOTICE_PUBLISHER_ROLES,
  MIN_NOTICE_TITLE,
  MAX_NOTICE_TITLE,
  MAX_NOTICE_CONTENT,
  MAX_NOTICE_SEARCH,
  HIGHLIGHT_DAYS,
  assertCanManageNotice,
};
