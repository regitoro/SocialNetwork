import { ROLES } from './roles.js'

// Mismos valores y límites que el backend (libs/calendar.js). Úsalos siempre desde aquí, nunca escritos a mano.

// Qué es cada elemento del calendario personal
export const EVENT_KINDS = Object.freeze({
  SCHOOL: 'school', // evento escolar que agregaste
  GROUP: 'group', // evento de uno de tus grupos (aparece solo)
  TASK: 'task', // tarea personal
  RESERVATION: 'reservation', // apartado de cancha aprobado (Deportes; solo se ve, se cancela en "Mis apartados")
})

// Los COLORES (paletas de categorías, de tareas y el de los eventos de grupo) no se escriben aquí: vienen del
// backend con GET /calendar/colors → hook useCalendarColors (hooks/useCalendarColors.js).

// Filtros de "Mi calendario" y su leyenda
export const KIND_OPTIONS = [
  { value: EVENT_KINDS.SCHOOL, label: 'Escolares' },
  { value: EVENT_KINDS.GROUP, label: 'Grupos' },
  { value: EVENT_KINDS.TASK, label: 'Tareas' },
  { value: EVENT_KINDS.RESERVATION, label: 'Apartados' },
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

// localStorage: qué tipos se OCULTAN en "Mi calendario" (se guardan los ocultos y no los visibles para que un tipo
// nuevo, como los apartados, aparezca solo aunque ya hubiera filtros guardados)
export const CALENDAR_FILTERS_KEY = 'calendarHiddenKinds'

export const CALENDAR_PATH = '/calendario'

// Ruta del calendario abierto en una fecha ('YYYY-MM-DD'). Úsala siempre en lugar de escribir la URL a mano.
export function calendarPath(date) {
  return date ? `${CALENDAR_PATH}?date=${date}` : CALENDAR_PATH
}
// Pestañas de /calendario (?tab=)
export const CALENDAR_TABS = Object.freeze({ MINE: 'mi', INSTITUTIONAL: 'institucional', CATEGORIES: 'categorias' })
// Calendario institucional en un mes ('YYYY-MM'): para volver desde la vista de impresión
export const institutionalCalendarPath = (month) => `${CALENDAR_PATH}?tab=${CALENDAR_TABS.INSTITUTIONAL}&date=${month}-01`

// Vista de impresión del calendario institucional (sin el layout de la app): ?mes=YYYY-MM
export const INSTITUTIONAL_PRINT_PATH = `${CALENDAR_PATH}/institucional/imprimir`
export const institutionalPrintPath = (month) => `${INSTITUTIONAL_PRINT_PATH}?mes=${month}`
