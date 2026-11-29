import { Bus, ChessKnight, CircleDot, Goal, LandPlot, MapPin, Theater, Trophy, Volleyball } from 'lucide-react'
import { ROLES } from './roles.js'

// Mismos valores y límites que el backend (backend/src/libs/sports.js). Úsalos siempre desde aquí, nunca escritos
// a mano. Fechas y horas: texto 'YYYY-MM-DD' y 'HH:MM' (ver utils/calendarDates.js).

export const SPORTS_PATH = '/deportes'

// Pestañas de /deportes (?tab=)
export const SPORTS_TABS = Object.freeze({
  GAMES: 'partidos',
  COURTS: 'canchas',
  MINE: 'mis-apartados',
  REQUESTS: 'solicitudes', // solo Administrador y Administrativo
})

// /deportes?tab=... (Partidos no lleva parámetro)
export const sportsPath = (tab) => (tab && tab !== SPORTS_TABS.GAMES ? `${SPORTS_PATH}?tab=${tab}` : SPORTS_PATH)

// Detalle de un partido: /deportes?partido=:id (lo abre GamesTab en un modal)
export const GAME_PARAM = 'partido'
export const gamePath = (id) => `${SPORTS_PATH}?${GAME_PARAM}=${id}`

// Icono del menú
export const SPORTS_NAV_ICON = Trophy

// Valores del enum sport_type con su nombre en español y su icono
export const SPORTS = Object.freeze({
  futbol: { label: 'Fútbol', icon: Goal },
  basquetbol: { label: 'Básquetbol', icon: CircleDot },
  voleibol: { label: 'Voleibol', icon: Volleyball },
  ajedrez: { label: 'Ajedrez', icon: ChessKnight },
  otro: { label: 'Otro', icon: Trophy },
})
export const SPORT_OPTIONS = Object.entries(SPORTS).map(([value, sport]) => ({ value, ...sport }))
export const getSport = (value) => SPORTS[value] ?? SPORTS.otro

// Dónde se juega un partido (enum venue_type), con su etiqueta y su icono. Mismos valores que el backend
// (VENUE_TYPES en libs/sports.js). El texto para mostrar (venue_label) lo arma el backend.
export const VENUE_TYPES = Object.freeze({
  COURT: Object.freeze({ value: 'court', label: 'Cancha', icon: LandPlot }),
  AUDITORIUM: Object.freeze({ value: 'auditorium', label: 'Auditorio', icon: Theater }),
  UVAQ_OTHER: Object.freeze({ value: 'uvaq_other', label: 'Otro lugar de la UVAQ', icon: MapPin }),
  EXTERNAL: Object.freeze({ value: 'external', label: 'Externo', icon: Bus }),
})
export const getVenueType = (value) => Object.values(VENUE_TYPES).find((v) => v.value === value) ?? VENUE_TYPES.EXTERNAL

export const GAME_STATUS = Object.freeze({
  SCHEDULED: 'scheduled',
  FINISHED: 'finished',
  CANCELLED: 'cancelled',
})
export const GAME_STATUS_LABELS = Object.freeze({
  [GAME_STATUS.SCHEDULED]: 'Programado',
  [GAME_STATUS.FINISHED]: 'Terminado',
  [GAME_STATUS.CANCELLED]: 'Cancelado',
})
// Etiqueta de un partido programado con fecha pasada (game.result_pending, lo calcula el backend)
export const RESULT_PENDING_LABEL = 'Resultado pendiente'

export const GAME_WHEN = Object.freeze({ UPCOMING: 'upcoming', RESULTS: 'results' })

export const RESERVATION_STATUS = Object.freeze({
  PENDING: 'pending',
  APPROVED: 'approved',
  REJECTED: 'rejected',
  CANCELLED: 'cancelled',
})
// Insignia de cada estado: texto y colores (Tailwind; tenue con borde, como las demás insignias)
export const RESERVATION_STATUS_DISPLAY = Object.freeze({
  [RESERVATION_STATUS.PENDING]: { label: 'Pendiente', className: 'border-amber-500/30 bg-amber-500/10 text-amber-700' },
  [RESERVATION_STATUS.APPROVED]: { label: 'Aprobado', className: 'border-green-500/30 bg-green-500/10 text-green-700' },
  [RESERVATION_STATUS.REJECTED]: { label: 'Rechazado', className: 'border-red-500/30 bg-red-500/10 text-red-700' },
  [RESERVATION_STATUS.CANCELLED]: { label: 'Cancelado', className: 'border-white/[0.1] bg-white/[0.05] text-gray-600' },
})

// Color de cada equipo en las tarjetas de partido (ver DESIGN.md → Deportes): sale del nombre, así el mismo equipo
// siempre tiene el mismo color. Solo se usa en detalles (el punto y la inicial junto al nombre).
const TEAM_COLORS = ['#3B82F6', '#F97316', '#22C55E', '#EC4899', '#8B5CF6', '#14B8A6', '#F5A524', '#22D3EE', '#F43F5E']
export function teamColor(name = '') {
  let hash = 0
  for (const char of name.trim().toLowerCase()) hash = (hash * 31 + char.codePointAt(0)) >>> 0
  return TEAM_COLORS[hash % TEAM_COLORS.length]
}

// Quién gestiona partidos y canchas y revisa las solicitudes (la regla la valida el backend)
export const SPORTS_MANAGER_ROLES = Object.freeze([ROLES.ADMINISTRATIVO, ROLES.ADMINISTRADOR])

// ¿Un partido oficial le quita el horario a este apartado aprobado (un bloque del schedule)? Misma regla que el
// backend (canGameOverride): sí, si no es de otro partido y quien lo apartó NO es responsable (Alumno o Docente);
// esos apartados se cancelan y se les avisa. Los de otro partido o de un responsable bloquean (409).
export const canGameOverride = (block) => !block.game && !SPORTS_MANAGER_ROLES.includes(block.user?.role)

// Horario de las canchas: bloques de 1 hora; un apartado dura de 1 a 3 horas y un partido en cancha de 1 a 6
export const COURT_HOURS = Object.freeze({ open: '07:00', close: '21:00' })
// Días en que abren las canchas, con los números de getUTCDay (0 = domingo … 6 = sábado): de lunes a sábado.
// Mismo valor que el backend (COURT_DAYS); la universidad no abre los domingos.
export const COURT_DAYS = Object.freeze([1, 2, 3, 4, 5, 6])
export const CLOSED_DAY_MESSAGE = 'La universidad no abre los domingos'
export const MIN_RESERVATION_HOURS = 1
export const MAX_RESERVATION_HOURS = 3
export const MAX_ADVANCE_DAYS = 30
export const MAX_PENDING_PER_USER = 3
// Un partido en cancha aparta la cancha sola de su hora de inicio a la de fin: de 1 a 6 horas
export const MAX_GAME_HOURS = 6
export const MAX_SCHEDULE_DAYS = 14

// 'HH:MM' + horas → 'HH:MM'
export function addHours(time, hours) {
  return `${String(Number(time.slice(0, 2)) + hours).padStart(2, '0')}:00`
}

// Inicio de cada bloque de 1 hora: ['07:00', '08:00', ..., '20:00']
export const COURT_SLOTS = Array.from(
  { length: Number(COURT_HOURS.close.slice(0, 2)) - Number(COURT_HOURS.open.slice(0, 2)) },
  (_, index) => addHours(COURT_HOURS.open, index),
)

// ¿Los intervalos [aStart, aEnd) y [bStart, bEnd) se enciman? (misma regla que el backend; 9-10 y 10-11 no chocan)
export function overlaps(aStart, aEnd, bStart, bEnd) {
  return aStart < bEnd && bStart < aEnd
}

// Límites de los formularios
export const MIN_GAME_TITLE = 3
export const MAX_GAME_TITLE = 200
export const MAX_TEAM = 100
export const MIN_LOCATION = 3 // obligatorio en "Otro lugar de la UVAQ"
export const MAX_LOCATION = 200
export const MAX_DESCRIPTION = 5000
export const MAX_SCORE = 999
export const MIN_COURT_NAME = 3
export const MAX_COURT_NAME = 100
export const MIN_PURPOSE = 5
export const MAX_PURPOSE = 300
export const MIN_REASON = 3
export const MAX_REASON = 300

export const GAMES_PAGE_SIZE = 10
export const REQUESTS_PAGE_SIZE = 10

// Eventos de Socket.IO a los responsables
export const SPORTS_EVENTS = Object.freeze({
  PENDING_COUNT: 'reservations:pending-count', // { pending_count }
})
