// Constantes de los avisos de moderación (tabla moderation_actions). Úsalas siempre desde aquí, nunca escritas a
// mano (el frontend tiene las mismas en src/constants/moderation.js).
// No requiere services ni modelos para evitar dependencias circulares (el modelo la importa).
const { HttpError } = require('./errors');
const { REPORT_CATEGORIES } = require('./reports');

// Tipo de aviso (enum moderation_actions.type)
const MODERATION_TYPES = Object.freeze({
  WARNING: 'warning', // advertencia (no se borra nada)
  CONTENT_REMOVED: 'content_removed', // se eliminó contenido del usuario
});

// Qué contenido se eliminó (moderation_actions.content_type). Los valores coinciden con los de reports.target_type.
const MODERATION_CONTENT_TYPES = Object.freeze({
  POST: 'post',
  COMMENT: 'comment',
  USER: 'user', // solo en advertencias por un reporte de usuario
  MESSAGE: 'message',
  GROUP_MESSAGE: 'group_message',
  MARKETPLACE_POST: 'marketplace_post',
  MARKETPLACE_COMMENT: 'marketplace_comment',
  NOTICE: 'notice',
});

const MAX_MODERATION_MESSAGE = 500;
const REASON_REQUIRED_MESSAGE = 'Indica el motivo (reason_category) para eliminar contenido de otro usuario';

const CATEGORY_VALUES = Object.values(REPORT_CATEGORIES);

// Lee del body los datos del moderador: { reason_category?, message? } → { reasonCategory, message }
// - reason_category: una de REPORT_CATEGORIES (otra → 400). Si falta queda null: el service decide si es
//   obligatoria (al borrar contenido ajeno como moderador) o no (al borrar lo propio).
// - message: texto con trim, máximo MAX_MODERATION_MESSAGE; vacío → null.
// Se usa en los controllers de todas las rutas de borrado y en PATCH /admin/reports/:id.
function readModeration(body = {}, { required = false } = {}) {
  const { reason_category: reason, message } = body || {};
  let reasonCategory = null;
  if (reason !== undefined && reason !== null && reason !== '') {
    if (!CATEGORY_VALUES.includes(reason)) throw new HttpError(400, 'El motivo no es válido');
    reasonCategory = reason;
  } else if (required) {
    throw new HttpError(400, 'Indica el motivo (reason_category)');
  }

  let text = null;
  if (message !== undefined && message !== null) {
    if (typeof message !== 'string') throw new HttpError(400, 'El mensaje debe ser texto');
    text = message.trim() || null;
    if (text && text.length > MAX_MODERATION_MESSAGE) {
      throw new HttpError(400, `El mensaje no puede pasar de ${MAX_MODERATION_MESSAGE} caracteres`);
    }
  }
  return { reasonCategory, message: text };
}

module.exports = {
  MODERATION_TYPES,
  MODERATION_CONTENT_TYPES,
  MAX_MODERATION_MESSAGE,
  REASON_REQUIRED_MESSAGE,
  readModeration,
};
