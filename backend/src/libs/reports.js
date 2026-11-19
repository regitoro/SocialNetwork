// Constantes de los reportes. Úsalas siempre desde aquí, nunca escritas a mano
// (el frontend tiene las mismas en src/constants/reports.js).
// No requiere ningún otro módulo para evitar dependencias circulares (el modelo la importa).

// Qué se puede reportar (valores del enum reports.target_type)
const REPORT_TARGETS = Object.freeze({
  POST: 'post',
  COMMENT: 'comment',
  USER: 'user',
  MESSAGE: 'message',
  MARKETPLACE_POST: 'marketplace_post', // TODO: marketplace
  MARKETPLACE_COMMENT: 'marketplace_comment', // TODO: marketplace
  GROUP_MESSAGE: 'group_message',
});

// Los tipos que ya se pueden reportar (los demás responden 400 hasta que existan sus módulos)
const AVAILABLE_REPORT_TARGETS = Object.freeze([
  REPORT_TARGETS.POST,
  REPORT_TARGETS.COMMENT,
  REPORT_TARGETS.USER,
  REPORT_TARGETS.MESSAGE,
  REPORT_TARGETS.GROUP_MESSAGE,
]);

// Motivo del reporte (enum reports.category). El frontend los muestra en español.
const REPORT_CATEGORIES = Object.freeze({
  SPAM: 'spam',
  HARASSMENT: 'harassment',
  INAPPROPRIATE: 'inappropriate',
  FALSE_INFO: 'false_info',
  OTHER: 'other',
});

// Estado del reporte (enum reports.status)
const REPORT_STATUS = Object.freeze({
  PENDING: 'pending',
  REVIEWED: 'reviewed',
  DISMISSED: 'dismissed',
});

// Acciones del administrador sobre un reporte (PATCH /admin/reports/:id { action })
const REPORT_ACTIONS = Object.freeze({
  DISMISS: 'dismiss', // → dismissed: el contenido no infringe nada
  REVIEW: 'review', // → reviewed, sin más acciones
  DELETE_CONTENT: 'delete_content', // borra el post, comentario o mensaje → reviewed
  SUSPEND_USER: 'suspend_user', // suspende al autor → reviewed
});

// Eventos de Socket.IO para los administradores activos
const REPORT_EVENTS = Object.freeze({
  NEW: 'report:new', // servidor → administradores: { pending_count } (alguien creó un reporte)
  COUNT: 'report:count', // servidor → administradores: { pending_count } (se resolvieron reportes)
});

const MAX_REPORT_DETAILS = 500;

module.exports = {
  REPORT_TARGETS,
  AVAILABLE_REPORT_TARGETS,
  REPORT_CATEGORIES,
  REPORT_STATUS,
  REPORT_ACTIONS,
  REPORT_EVENTS,
  MAX_REPORT_DETAILS,
};
