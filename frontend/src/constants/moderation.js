import { CATEGORY_OPTIONS, findOption } from './reports.js'

// Mismos valores que el backend (libs/moderation.js). Úsalos siempre desde aquí, nunca escritos a mano.

// Tipo de aviso de moderación
export const MODERATION_TYPES = Object.freeze({
  WARNING: 'warning', // advertencia (no se borró nada)
  CONTENT_REMOVED: 'content_removed', // se eliminó contenido del usuario
})

// Qué contenido era (moderation_actions.content_type) → texto en minúsculas para la frase
// "Se eliminó tu {tipo} por: {motivo}"
export const CONTENT_TYPE_LABELS = Object.freeze({
  post: 'publicación',
  comment: 'comentario',
  user: 'perfil',
  message: 'mensaje',
  group_message: 'mensaje en un grupo',
  marketplace_post: 'producto del Marketplace',
  marketplace_comment: 'pregunta del Marketplace',
  notice: 'noticia',
})
export const contentTypeLabel = (type) => CONTENT_TYPE_LABELS[type] ?? 'contenido'

// Motivo en español (las mismas categorías que los reportes)
export const reasonLabel = (category) => findOption(CATEGORY_OPTIONS, category).label

export const MAX_MODERATION_MESSAGE = 500
// Desde cuántas advertencias se resalta el número en el panel
export const WARNINGS_HIGHLIGHT = 3
export const SUSPENSION_NOTICE = 'Si acumulas advertencias, tu cuenta puede ser suspendida'
// Copia del contenido en el aviso emergente: se recorta a estos caracteres
export const SNAPSHOT_PREVIEW_LENGTH = 300

export const MODERATION_PATH = '/avisos-moderacion'

// Título del aviso: "Recibiste una advertencia por: Spam" / "Se eliminó tu publicación por: Spam"
export function moderationTitle(action) {
  const reason = reasonLabel(action.reason_category)
  return action.type === MODERATION_TYPES.WARNING
    ? `Recibiste una advertencia por: ${reason}`
    : `Se eliminó tu ${contentTypeLabel(action.content_type)} por: ${reason}`
}
