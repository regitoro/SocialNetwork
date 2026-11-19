import { ROLES } from './roles.js'

// Mismos valores y límites que el backend (libs/calendar.js). Úsalos siempre desde aquí, nunca escritos a mano.

// Qué es cada elemento del calendario personal
export const EVENT_KINDS = Object.freeze({
  SCHOOL: 'school', // evento escolar que agregaste
  GROUP: 'group', // evento de uno de tus grupos (aparece solo)
  TASK: 'task', // tarea personal
})

// Colores fijos (las categorías tienen el suyo)
export const TASK_COLOR = '#0EA5E9'
export const GROUP_EVENT_COLOR = '#14B8A6'
export const DEFAULT_CATEGORY_COLOR = '#3B82F6'

// Filtros de "Mi calendario" y su leyenda (los escolares usan el color de su categoría)
export const KIND_OPTIONS = [
  { value: EVENT_KINDS.SCHOOL, label: 'Escolares', color: DEFAULT_CATEGORY_COLOR },
  { value: EVENT_KINDS.GROUP, label: 'Grupos', color: GROUP_EVENT_COLOR },
  { value: EVENT_KINDS.TASK, label: 'Tareas', color: TASK_COLOR },
]

// Quién crea eventos escolares y administra las categorías (el backend es quien valida)
export const SCHOOL_EVENT_CREATOR_ROLES = Object.freeze([ROLES.ADMINISTRATIVO, ROLES.ADMINISTRADOR])
export const CATEGORY_MANAGER_ROLES = SCHOOL_EVENT_CREATOR_ROLES

export const MIN_EVENT_TITLE = 3
export const MAX_EVENT_TITLE = 200
export const MAX_EVENT_DESCRIPTION = 5000
export const MAX_EVENT_LOCATION = 200
export const MAX_CATEGORY_NAME = 100
export const UPCOMING_DAYS = 7

// localStorage: qué tipos se muestran en "Mi calendario"
export const CALENDAR_FILTERS_KEY = 'calendarFilters'

export const CALENDAR_PATH = '/calendario'

// Ruta del calendario abierto en una fecha ('YYYY-MM-DD'). Úsala siempre en lugar de escribir la URL a mano.
export function calendarPath(date) {
  return date ? `${CALENDAR_PATH}?date=${date}` : CALENDAR_PATH
}
