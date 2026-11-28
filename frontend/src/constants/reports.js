import { FileText, MessageCircle, MessageCircleQuestion, MessageSquareText, MessagesSquare, ShoppingBag, UserRound } from 'lucide-react'

// Mismos valores que el backend (libs/reports.js). Úsalos siempre desde aquí, nunca escritos a mano.

// Qué se puede reportar
export const REPORT_TARGETS = Object.freeze({
  POST: 'post',
  COMMENT: 'comment',
  USER: 'user',
  MESSAGE: 'message',
  GROUP_MESSAGE: 'group_message',
  MARKETPLACE_POST: 'marketplace_post',
  MARKETPLACE_COMMENT: 'marketplace_comment', // pregunta al vendedor
})

// Motivos del reporte (valor del backend → texto y color en la interfaz)
export const REPORT_CATEGORIES = Object.freeze({
  SPAM: 'spam',
  HARASSMENT: 'harassment',
  INAPPROPRIATE: 'inappropriate',
  FALSE_INFO: 'false_info',
  OTHER: 'other',
})

// Opciones en el orden en que se muestran. color: clases de Tailwind de la etiqueta.
export const CATEGORY_OPTIONS = [
  { value: REPORT_CATEGORIES.SPAM, label: 'Spam', color: 'bg-amber-100 text-amber-800' },
  { value: REPORT_CATEGORIES.HARASSMENT, label: 'Acoso', color: 'bg-red-100 text-red-700' },
  { value: REPORT_CATEGORIES.INAPPROPRIATE, label: 'Contenido inapropiado', color: 'bg-fuchsia-100 text-fuchsia-700' },
  { value: REPORT_CATEGORIES.FALSE_INFO, label: 'Información falsa', color: 'bg-sky-100 text-sky-700' },
  { value: REPORT_CATEGORIES.OTHER, label: 'Otro', color: 'bg-gray-100 text-gray-700' },
]

// Texto e icono de cada tipo de contenido
export const TARGET_OPTIONS = [
  { value: REPORT_TARGETS.POST, label: 'Publicación', icon: FileText },
  { value: REPORT_TARGETS.COMMENT, label: 'Comentario', icon: MessageSquareText },
  { value: REPORT_TARGETS.USER, label: 'Usuario', icon: UserRound },
  { value: REPORT_TARGETS.MESSAGE, label: 'Mensaje', icon: MessageCircle },
  { value: REPORT_TARGETS.GROUP_MESSAGE, label: 'Mensaje de grupo', icon: MessagesSquare },
  { value: REPORT_TARGETS.MARKETPLACE_POST, label: 'Producto', icon: ShoppingBag },
  { value: REPORT_TARGETS.MARKETPLACE_COMMENT, label: 'Pregunta del Marketplace', icon: MessageCircleQuestion },
]

export const REPORT_STATUS = Object.freeze({
  PENDING: 'pending',
  REVIEWED: 'reviewed',
  DISMISSED: 'dismissed',
})

// Filtro de estado del panel (el backend usa "pendientes" si no se manda)
export const STATUS_OPTIONS = [
  { value: REPORT_STATUS.PENDING, label: 'Pendientes' },
  { value: REPORT_STATUS.REVIEWED, label: 'Revisados' },
  { value: REPORT_STATUS.DISMISSED, label: 'Descartados' },
]

// Acciones del administrador (PATCH /admin/reports/:id { action })
export const REPORT_ACTIONS = Object.freeze({
  DISMISS: 'dismiss',
  REVIEW: 'review',
  DELETE_CONTENT: 'delete_content',
  SUSPEND_USER: 'suspend_user',
  WARN: 'warn', // advertencia al autor (con motivo y mensaje), sin borrar nada
})

// Eventos de Socket.IO (solo los reciben los administradores)
export const REPORT_EVENTS = Object.freeze({
  NEW: 'report:new', // { pending_count } alguien creó un reporte
  COUNT: 'report:count', // { pending_count } se resolvieron reportes
})

export const MAX_REPORT_DETAILS = 500
export const REPORTS_PAGE_SIZE = 20

// Busca la opción de un valor (categoría, tipo o estado). Si no la encuentra, devuelve una genérica.
export function findOption(options, value) {
  return options.find((option) => option.value === value) ?? { value, label: value, color: 'bg-gray-100 text-gray-700' }
}
