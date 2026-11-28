const { ModerationAction, User } = require('../models');
const { HttpError } = require('../libs/errors');
const { NOTIFICATION_TYPES } = require('../libs/notificationTypes');
const { MODERATION_TYPES, REASON_REQUIRED_MESSAGE } = require('../libs/moderation');
const notificationsService = require('./notifications.service');
// Diferido: users.service → posts.service → moderation.service (si no, sería un require circular)
const usersService = () => require('./users.service');

// Avisos de moderación (tabla moderation_actions): advertencias y "se eliminó tu contenido".
// - createModerationAction es la ÚNICA función que los crea: guarda el aviso y notifica al usuario.
// - recordContentRemoval es la ÚNICA regla de "¿hay que avisar al autor de que se borró su contenido?"; la llaman
//   las funciones de borrado de cada dominio (posts, comentarios, productos, preguntas, noticias, mensajes).
// - Nunca se revela quién reportó: ni el aviso del usuario ni la notificación traen report_id ni datos del reporte.
//   La notificación va con actor_id = null (la "envía" la moderación, no una persona).

const NOTIFICATION_BY_TYPE = Object.freeze({
  [MODERATION_TYPES.WARNING]: NOTIFICATION_TYPES.MODERATION_WARNING,
  [MODERATION_TYPES.CONTENT_REMOVED]: NOTIFICATION_TYPES.CONTENT_REMOVED,
});

// Guarda el aviso y notifica a userId (notify: la notificación se emite después del commit si hay transacción).
// reasonCategory: una de REPORT_CATEGORIES (ya validada); message: opcional (ya validado). → la fila creada
async function createModerationAction(
  { userId, moderatorId = null, type, contentType = null, snapshot = null, reasonCategory, message = null, reportId = null },
  { transaction } = {}
) {
  const action = await ModerationAction.create(
    {
      user_id: userId,
      moderator_id: moderatorId,
      type,
      content_type: contentType,
      content_snapshot: snapshot,
      reason_category: reasonCategory,
      message,
      report_id: reportId,
    },
    { transaction }
  );
  await notificationsService.notify(
    { userId, actorId: null, type: NOTIFICATION_BY_TYPE[type], referenceId: action.id },
    { transaction }
  );
  return action;
}

// Se va a borrar contenido de authorId. ¿Lo borra un moderador? Entonces el motivo es obligatorio (400) y se crea
// el aviso content_removed para el autor (dentro de la transacción del borrado: si algo falla, no queda nada).
// No hay aviso (ni se pide motivo) cuando:
// - quien borra es el autor (authorId === moderator.id), o
// - es el dueño del post o producto donde está el comentario (ownerId === moderator.id): borrar comentarios en lo
//   tuyo no es moderar.
// moderation: { reasonCategory, message, reportId } (de readModeration en el controller, o del reporte).
// Llamarla ANTES de borrar, dentro de la misma transacción. → el aviso creado o null
async function recordContentRemoval(moderator, { authorId, ownerId = null, contentType, snapshot }, moderation = {}, { transaction } = {}) {
  if (!authorId || authorId === moderator.id || ownerId === moderator.id) return null;
  if (!moderation.reasonCategory) throw new HttpError(400, REASON_REQUIRED_MESSAGE);
  return createModerationAction(
    {
      userId: authorId,
      moderatorId: moderator.id,
      type: MODERATION_TYPES.CONTENT_REMOVED,
      contentType,
      snapshot,
      reasonCategory: moderation.reasonCategory,
      message: moderation.message ?? null,
      reportId: moderation.reportId ?? null,
    },
    { transaction }
  );
}

// --- Consultas ---

// Lo que ve el propio usuario: SIN report_id ni moderador (no se revela quién reportó ni quién moderó)
function formatOwnAction(a) {
  return {
    id: a.id,
    type: a.type,
    content_type: a.content_type,
    content_snapshot: a.content_snapshot,
    reason_category: a.reason_category,
    message: a.message,
    acknowledged_at: a.acknowledged_at,
    created_at: a.createdAt,
  };
}

// Lo que ve un Administrador en el historial de un usuario: además quién lo envió y si vino de un reporte
// (el id del reporte, nunca quién reportó)
function formatAdminAction(a) {
  return {
    ...formatOwnAction(a),
    moderator: a.moderator ? usersService().formatUserSummary(a.moderator) : null,
    report_id: a.report_id,
  };
}

// Mis avisos, del más reciente al más antiguo. pendingOnly: solo los que no he confirmado.
async function getMyActions(user, { pendingOnly = false } = {}) {
  const where = { user_id: user.id };
  if (pendingOnly) where.acknowledged_at = null;
  const rows = await ModerationAction.findAll({
    where,
    // Los pendientes se muestran uno tras otro, del más antiguo al más nuevo
    order: pendingOnly ? [['createdAt', 'ASC'], ['id', 'ASC']] : [['createdAt', 'DESC'], ['id', 'DESC']],
  });
  return rows.map(formatOwnAction);
}

// "Entendido". Un aviso de otro usuario → 404. Confirmarlo dos veces no cambia la fecha.
async function acknowledge(user, id) {
  const action = await ModerationAction.findOne({ where: { id, user_id: user.id } });
  if (!action) throw new HttpError(404, 'Aviso no encontrado');
  if (!action.acknowledged_at) await action.update({ acknowledged_at: new Date() });
  return formatOwnAction(action);
}

// Historial de avisos de un usuario (Administrador)
async function getUserActions(userId) {
  if (!(await User.findByPk(userId, { attributes: ['id'] }))) throw new HttpError(404, 'Usuario no encontrado');
  const rows = await ModerationAction.findAll({
    where: { user_id: userId },
    include: [{ model: User, as: 'moderator', attributes: ['id', 'username', 'full_name'], include: usersService().userIncludes() }],
    order: [['createdAt', 'DESC'], ['id', 'DESC']],
  });
  return rows.map(formatAdminAction);
}

module.exports = {
  createModerationAction,
  recordContentRemoval,
  getMyActions,
  acknowledge,
  getUserActions,
};
