import { ROLES } from './roles.js'

// Mismos valores y límites que el backend (libs/notices.js). Úsalos siempre desde aquí, nunca escritos a mano.

export const NOTICE_PRIORITIES = Object.freeze({
  LOW: 'low',
  MEDIUM: 'medium',
  HIGH: 'high',
})

// Cómo se ve cada prioridad, de la más alta a la más baja (orden del filtro y del selector).
// badge: insignia tenue (fondo 10 %, borde 30 % y texto del color). bar: barra izquierda de la tarjeta (solo la alta:
// los avisos importantes se marcan con la barra y el ícono, sin fondos rojos; ver DESIGN.md).
export const PRIORITY_OPTIONS = [
  { value: NOTICE_PRIORITIES.HIGH, label: 'Alta', badge: 'border-red-500/30 bg-red-500/10 text-red-700', bar: 'bg-red-500' },
  { value: NOTICE_PRIORITIES.MEDIUM, label: 'Media', badge: 'border-amber-500/30 bg-amber-500/10 text-amber-700', bar: null },
  { value: NOTICE_PRIORITIES.LOW, label: 'Baja', badge: 'border-white/[0.1] bg-white/[0.05] text-gray-600', bar: null },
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
