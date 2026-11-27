import { ROLES } from './roles.js'

// Mismos valores y límites que el backend (libs/notices.js). Úsalos siempre desde aquí, nunca escritos a mano.

export const NOTICE_PRIORITIES = Object.freeze({
  LOW: 'low',
  MEDIUM: 'medium',
  HIGH: 'high',
})

// Cómo se ve cada prioridad, de la más alta a la más baja (orden del filtro y del selector).
// badge: etiqueta de color. card: borde y fondo de la tarjeta (solo la alta se distingue).
export const PRIORITY_OPTIONS = [
  {
    value: NOTICE_PRIORITIES.HIGH,
    label: 'Alta',
    badge: 'bg-red-100 text-red-700',
    card: 'border-red-200 border-l-4 border-l-red-500 bg-red-50/40',
  },
  { value: NOTICE_PRIORITIES.MEDIUM, label: 'Media', badge: 'bg-amber-100 text-amber-800', card: 'border-gray-200 bg-surface' },
  { value: NOTICE_PRIORITIES.LOW, label: 'Baja', badge: 'bg-gray-100 text-gray-700', card: 'border-gray-200 bg-surface' },
]

// Opción de una prioridad (si llega un valor desconocido, se trata como media)
export function getPriorityOption(value) {
  return PRIORITY_OPTIONS.find((option) => option.value === value) ?? PRIORITY_OPTIONS[1]
}

// Quién puede publicar noticias (el backend es quien valida)
export const NOTICE_PUBLISHER_ROLES = Object.freeze([ROLES.ADMINISTRADOR, ROLES.ADMINISTRATIVO])

export const MIN_NOTICE_TITLE = 3
export const MAX_NOTICE_TITLE = 200
export const MAX_NOTICE_CONTENT = 10000

// localStorage: ids de las noticias destacadas que el usuario cerró en el Feed
export const DISMISSED_NOTICES_KEY = 'dismissedNotices'

export const NOTICES_PATH = '/noticias'

// Ruta de una noticia. Úsala siempre en lugar de escribir la URL a mano.
export function noticePath(id) {
  return `${NOTICES_PATH}/${id}`
}
