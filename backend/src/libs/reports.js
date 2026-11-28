// Constantes de los reportes. Úsalas siempre desde aquí, nunca escritas a mano
// (el frontend tiene las mismas en src/constants/reports.js).
// No requiere ningún otro módulo para evitar dependencias circulares (el modelo la importa).

// Qué se puede reportar (valores del enum reports.target_type)
const REPORT_TARGETS = Object.freeze({
  POST: 'post',
  COMMENT: 'comment',
  USER: 'user',
  MESSAGE: 'message',
  MARKETPLACE_POST: 'marketplace_post',
  MARKETPLACE_COMMENT: 'marketplace_comment',
  GROUP_MESSAGE: 'group_message',
});

// Los tipos que ya se pueden reportar (hoy, todos)
const AVAILABLE_REPORT_TARGETS = Object.freeze([
  REPORT_TARGETS.POST,
  REPORT_TARGETS.COMMENT,
  REPORT_TARGETS.USER,
  REPORT_TARGETS.MESSAGE,
  REPORT_TARGETS.GROUP_MESSAGE,
  REPORT_TARGETS.MARKETPLACE_POST,
  REPORT_TARGETS.MARKETPLACE_COMMENT,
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
  // borra el post, comentario, mensaje, producto o pregunta → reviewed. Requiere reason_category (y acepta message):
  // el autor recibe el aviso content_removed. Con also_warn: true, además una advertencia.
  DELETE_CONTENT: 'delete_content',
  SUSPEND_USER: 'suspend_user', // suspende al autor → reviewed
  // advertencia al autor (aviso warning con reason_category obligatoria y message opcional) → reviewed. No borra nada.
  WARN: 'warn',
});

// Eventos de Socket.IO para los administradores activos
const REPORT_EVENTS = Object.freeze({
  NEW: 'report:new', // servidor → administradores: { pending_count } (alguien creó un reporte)
  COUNT: 'report:count', // servidor → administradores: { pending_count } (se resolvieron reportes)
});

const MAX_REPORT_DETAILS = 500;

// Un administrador NO ve ni resuelve los reportes sobre sí mismo (podría descartarlos y vería quién lo reportó):
// los revisan los demás administradores. Condición SQL "este reporte NO es sobre adminId" para usarla dentro de
// otras consultas (lista, contadores, same_target_count y pending_reports de las estadísticas).
// alias: referencia SQL de la tabla reports escrita en el código (ej. '"Report"' o 'r').
// En los services se usa a través de excludeOwnReports (reports.service.js).
function excludeOwnReportsSql(adminId, alias) {
  const id = Number(adminId);
  if (!Number.isInteger(id)) throw new Error(`excludeOwnReportsSql: adminId inválido (${adminId})`);
  return `(${alias}.reported_user_id IS NULL OR ${alias}.reported_user_id <> ${id})`;
}

module.exports = {
  excludeOwnReportsSql,
  REPORT_TARGETS,
  AVAILABLE_REPORT_TARGETS,
  REPORT_CATEGORIES,
  REPORT_STATUS,
  REPORT_ACTIONS,
  REPORT_EVENTS,
  MAX_REPORT_DETAILS,
};
