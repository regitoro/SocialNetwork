const sequelize = require('../libs/sequelize');
const { ModerationAction, ModerationActionImage, Image, User } = require('../models');
const { HttpError } = require('../libs/errors');
const { getImageUrl } = require('../libs/storage');
const mediaService = require('./media.service');
const { NOTIFICATION_TYPES } = require('../libs/notificationTypes');
const { MODERATION_TYPES, REASON_REQUIRED_MESSAGE } = require('../libs/moderation');
const notificationsService = require('./notifications.service');
// Diferido: users.service → posts.service → moderation.service (si no, sería un require circular)
const usersService = () => require('./users.service');

// Avisos de moderación (tabla moderation_actions): advertencias y "se eliminó tu contenido".
// - createModerationAction es la ÚNICA función que los crea: guarda el aviso y notifica al usuario.
// - recordContentRemoval es la ÚNICA regla de "¿hay que avisar al autor de que se borró su contenido?"; la llaman
//   las funciones de borrado de cada dominio (posts, comentarios, productos, preguntas, noticias, mensajes).
// - Las imágenes del contenido (posts y productos) se guardan en moderation_action_images: el usuario las sigue
//   viendo en el aviso aunque el contenido se borre (deleteImagesIfUnused no borra las que usa un aviso). Solo se
//   devuelven en los avisos (al destinatario y a los administradores), nunca en otro lugar.
// - Nunca se revela quién reportó: ni el aviso del usuario ni la notificación traen report_id ni datos del reporte.
//   La notificación va con actor_id = null (la "envía" la moderación, no una persona).

const NOTIFICATION_BY_TYPE = Object.freeze({
  [MODERATION_TYPES.WARNING]: NOTIFICATION_TYPES.MODERATION_WARNING,
  [MODERATION_TYPES.CONTENT_REMOVED]: NOTIFICATION_TYPES.CONTENT_REMOVED,
});

// Guarda el aviso (con las imágenes de su contenido) y notifica a userId (notify: la notificación se emite después
// del commit). reasonCategory: una de REPORT_CATEGORIES (ya validada); message: opcional (ya validado).
// imageIds: ids de images del contenido, en su orden (se toman ANTES de borrarlo). Aviso + imágenes + notificación
// en UNA transacción: la de quien llama (ej. el borrado del contenido) o una propia si no la hay. → la fila creada
async function createModerationAction(data, { transaction } = {}) {
  if (!transaction) {
    return sequelize.transaction((own) => createModerationAction(data, { transaction: own }));
  }
  const {
    userId,
    moderatorId = null,
    type,
    contentType = null,
    snapshot = null,
    reasonCategory,
    message = null,
    reportId = null,
    imageIds = [],
  } = data;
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
  const ids = [...new Set(imageIds.filter(Boolean))];
  if (ids.length > 0) {
    await ModerationActionImage.bulkCreate(
      ids.map((imageId) => ({ moderation_action_id: action.id, image_id: imageId })),
      { transaction }
    );
  }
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
// imageIds: las imágenes del contenido (posts y productos), para conservarlas en el aviso. Después del commit, quien
// borra llama a deleteImagesIfUnused: las que quedaron en el aviso no se borran.
// moderation: { reasonCategory, message, reportId } (de readModeration en el controller, o del reporte).
// Llamarla ANTES de borrar, dentro de la misma transacción. → el aviso creado o null
async function recordContentRemoval(moderator, { authorId, ownerId = null, contentType, snapshot, imageIds = [] }, moderation = {}, { transaction } = {}) {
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
      imageIds,
    },
    { transaction }
  );
}

// Borra avisos (where de ModerationAction, ej. { user_id }) y después las imágenes que solo ellos conservaban, para
// no dejar archivos huérfanos. Usarla ANTES de borrar a un usuario (el cascade de la BD no limpia los archivos).
async function deleteModerationActions(where, { transaction } = {}) {
  const actions = await ModerationAction.findAll({ where, attributes: ['id'], transaction });
  if (actions.length === 0) return;
  const actionIds = actions.map((a) => a.id);
  const rows = await ModerationActionImage.findAll({
    where: { moderation_action_id: actionIds },
    attributes: ['image_id'],
    transaction,
  });
  await ModerationAction.destroy({ where: { id: actionIds }, transaction }); // moderation_action_images en cascada
  await mediaService.deleteImagesIfUnused(rows.map((row) => row.image_id), transaction);
}

// --- Consultas ---

// Imágenes de VARIOS avisos con UNA sola consulta → Map(actionId → [{ id, url }]) en el orden del contenido
async function loadImagesByAction(actionIds) {
  const byAction = new Map(actionIds.map((id) => [id, []]));
  if (actionIds.length === 0) return byAction;
  const rows = await ModerationActionImage.findAll({
    where: { moderation_action_id: actionIds },
    attributes: ['moderation_action_id'],
    include: [{ model: Image, as: 'image', attributes: ['id', 'image_path'] }],
    order: [['id', 'ASC']],
  });
  rows.forEach((row) => {
    byAction.get(row.moderation_action_id).push({ id: row.image.id, url: getImageUrl(row.image.image_path) });
  });
  return byAction;
}

// Formatea una lista de avisos con sus imágenes (una consulta para todas)
async function formatActions(rows, format) {
  const images = await loadImagesByAction(rows.map((a) => a.id));
  return rows.map((a) => format(a, images.get(a.id)));
}

// Lo que ve el propio usuario: SIN report_id ni moderador (no se revela quién reportó ni quién moderó).
// images: [{ id, url }] de loadImagesByAction
function formatOwnAction(a, images = []) {
  return {
    id: a.id,
    type: a.type,
    content_type: a.content_type,
    content_snapshot: a.content_snapshot,
    images,
    reason_category: a.reason_category,
    message: a.message,
    acknowledged_at: a.acknowledged_at,
    created_at: a.createdAt,
  };
}

// Lo que ve un Administrador en el historial de un usuario: además quién lo envió y si vino de un reporte
// (el id del reporte, nunca quién reportó)
function formatAdminAction(a, images = []) {
  return {
    ...formatOwnAction(a, images),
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
  return formatActions(rows, formatOwnAction);
}

// "Entendido". Un aviso de otro usuario → 404. Confirmarlo dos veces no cambia la fecha.
async function acknowledge(user, id) {
  const action = await ModerationAction.findOne({ where: { id, user_id: user.id } });
  if (!action) throw new HttpError(404, 'Aviso no encontrado');
  if (!action.acknowledged_at) await action.update({ acknowledged_at: new Date() });
  const images = await loadImagesByAction([action.id]);
  return formatOwnAction(action, images.get(action.id));
}

// Historial de avisos de un usuario (Administrador)
async function getUserActions(userId) {
  if (!(await User.findByPk(userId, { attributes: ['id'] }))) throw new HttpError(404, 'Usuario no encontrado');
  const rows = await ModerationAction.findAll({
    where: { user_id: userId },
    include: [{ model: User, as: 'moderator', attributes: ['id', 'username', 'full_name'], include: usersService().userIncludes() }],
    order: [['createdAt', 'DESC'], ['id', 'DESC']],
  });
  return formatActions(rows, formatAdminAction);
}

module.exports = {
  createModerationAction,
  recordContentRemoval,
  deleteModerationActions,
  getMyActions,
  acknowledge,
  getUserActions,
};
