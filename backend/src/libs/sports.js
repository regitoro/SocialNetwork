const { ROLES } = require('./roles');

// Constantes y reglas de horario de Deportes (partidos, canchas y apartados). Úsalas siempre desde aquí, nunca
// escritas a mano (el frontend tiene las mismas en src/constants/sports.js).
// No requiere ningún modelo para evitar dependencias circulares (los modelos la importan).
//
// FECHAS Y HORAS: misma regla que el Calendario (libs/calendar.js). game_date y reservation_date son DATEONLY y se
// manejan como texto 'YYYY-MM-DD'; las horas como texto 'HH:MM'; "hoy" y "ahora" con today() y currentTime()
// (America/Mexico_City). Las horas 'HH:MM' se pueden comparar como texto porque siempre llevan dos dígitos.

// Valores del enum sport_type, con su nombre en español (el icono lo pone el frontend)
const SPORTS = Object.freeze({
  futbol: 'Fútbol',
  basquetbol: 'Básquetbol',
  voleibol: 'Voleibol',
  ajedrez: 'Ajedrez',
  otro: 'Otro',
});
const SPORT_TYPES = Object.freeze(Object.keys(SPORTS));

// Dónde se juega un partido (enum venue_type), con su etiqueta en español. Úsalas como VENUE_TYPES.COURT.value.
// - court: una cancha de la UVAQ (court_id y end_time obligatorios; aparta la cancha sola).
// - auditorium: el auditorio de la UVAQ (sin court_id ni location).
// - uvaq_other: otro lugar de la UVAQ (location obligatorio).
// - external: fuera de la UVAQ (location opcional).
const VENUE_TYPES = Object.freeze({
  COURT: Object.freeze({ value: 'court', label: 'Cancha' }),
  AUDITORIUM: Object.freeze({ value: 'auditorium', label: 'Auditorio' }),
  UVAQ_OTHER: Object.freeze({ value: 'uvaq_other', label: 'Otro lugar de la UVAQ' }),
  EXTERNAL: Object.freeze({ value: 'external', label: 'Externo' }),
});
const VENUE_TYPE_VALUES = Object.freeze(Object.values(VENUE_TYPES).map((v) => v.value));
const DEFAULT_VENUE_TYPE = VENUE_TYPES.COURT.value;
// Prefijo de venue_label: dentro o fuera de la universidad
const VENUE_PLACES = Object.freeze({ UVAQ: 'UVAQ', EXTERNAL: 'Externo' });

// Valores del enum game_status
const GAME_STATUS = Object.freeze({
  SCHEDULED: 'scheduled', // programado
  FINISHED: 'finished', // terminado (con marcador)
  CANCELLED: 'cancelled',
});

// Valores del enum reservation_status
const RESERVATION_STATUS = Object.freeze({
  PENDING: 'pending',
  APPROVED: 'approved',
  REJECTED: 'rejected',
  CANCELLED: 'cancelled',
});

// GET /sports/games?when=
// - upcoming: desde hoy y sin resultado (fecha ascendente)
// - results: terminados o con fecha pasada (fecha descendente)
const GAME_WHEN = Object.freeze({ UPCOMING: 'upcoming', RESULTS: 'results' });

// Quién crea, edita y borra partidos, gestiona canchas y aprueba, rechaza o cancela apartados ajenos
const SPORTS_MANAGER_ROLES = Object.freeze([ROLES.ADMINISTRATIVO, ROLES.ADMINISTRADOR]);

// Horario de las canchas: bloques de 1 hora; un apartado dura de 1 a 3 horas y un partido en cancha de 1 a 6
const COURT_HOURS = Object.freeze({ open: '07:00', close: '21:00' });
// Días en que abren las canchas, con los números de getUTCDay (0 = domingo … 6 = sábado): de lunes a sábado.
// La universidad no abre los domingos.
const COURT_DAYS = Object.freeze([1, 2, 3, 4, 5, 6]);
const CLOSED_DAY_MESSAGE = 'La universidad no abre los domingos';
const SLOT_MINUTES = 60;
const MIN_RESERVATION_HOURS = 1;
const MAX_RESERVATION_HOURS = 3;
const MAX_ADVANCE_DAYS = 30; // se aparta desde hoy hasta 30 días después
const MAX_PENDING_PER_USER = 3;
// Un partido en cancha (venue_type = court) aparta la cancha sola de game_time a end_time: de 1 a 6 horas
const MAX_GAME_HOURS = 6;
const MAX_SCHEDULE_DAYS = 14; // rango máximo de GET /sports/courts/:id/schedule

// Motivo con que se rechazan solas las solicitudes pendientes que chocan con una que se aprobó
const AUTO_REJECT_REASON = 'Horario ocupado';
// ... y las que chocan con el apartado automático de un partido
const GAME_AUTO_REJECT_REASON = 'Horario ocupado por un partido oficial';
// Motivo con que se cancelan los apartados APROBADOS de los usuarios (no responsables) cuando un partido oficial
// ocupa su horario (se guarda en rejection_reason y se le avisa con court_cancelled_by_game)
const GAME_OVERRIDE_REASON = 'Cancelado por un partido oficial. Lo sentimos';

// Cargar el marcador (status = finished) de un partido con fecha futura → 400
const FUTURE_RESULT_MESSAGE = 'Solo puedes cargar el resultado de partidos que ya se jugaron o son hoy';

// Límites (los valida el controller)
const MIN_TITLE = 3;
const MAX_TITLE = 200;
const MAX_TEAM = 100;
const MIN_LOCATION = 3; // obligatorio en uvaq_other
const MAX_LOCATION = 200;
const MAX_DESCRIPTION = 5000;
const MAX_SCORE = 999;
const MIN_COURT_NAME = 3;
const MAX_COURT_NAME = 100;
const MIN_PURPOSE = 5;
const MAX_PURPOSE = 300;
const MIN_REASON = 3;
const MAX_REASON = 300;

// Paginación por página
const DEFAULT_PAGE_SIZE = 10;
const MAX_PAGE_SIZE = 50;

// Canchas iniciales (las crea el seed, de forma idempotente, por nombre)
const DEFAULT_COURTS = Object.freeze([
  { name: 'Cancha de fútbol', sport: 'futbol' },
  { name: 'Cancha de básquetbol', sport: 'basquetbol' },
  { name: 'Cancha de voleibol', sport: 'voleibol' },
]);

// Eventos de Socket.IO a los responsables (Administrador y Administrativo activos)
const SPORTS_EVENTS = Object.freeze({
  PENDING_COUNT: 'reservations:pending-count', // { pending_count } (el mismo número para todos los responsables)
});

// Propósito del apartado automático de un partido (cabe en MAX_PURPOSE)
function gamePurpose(title) {
  return `Partido: ${title}`.slice(0, MAX_PURPOSE);
}

// --- Horas como texto 'HH:MM' ---

// 'HH:MM' → minutos desde las 00:00
function toMinutes(time) {
  const [hours, minutes] = time.split(':').map(Number);
  return hours * 60 + minutes;
}

// ¿Los intervalos [aStart, aEnd) y [bStart, bEnd) se enciman? ÚNICA regla de choque de horarios.
// Son intervalos semiabiertos: de 9 a 10 y de 10 a 11 NO chocan.
function overlaps(aStart, aEnd, bStart, bEnd) {
  return aStart < bEnd && bStart < aEnd;
}

// 'HH:MM' + horas → 'HH:MM' (en horas exactas)
function addHours(time, hours) {
  const minutes = toMinutes(time) + hours * 60;
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
}

// Mensaje del primer problema del bloque start-end ('HH:MM'), o null si cumple el horario de las canchas:
// horas exactas, dentro de COURT_HOURS y de 1 a maxHours horas (3 en las solicitudes; MAX_GAME_HOURS en los
// partidos). subject: con qué se empieza el mensaje ("El apartado", "El partido").
function slotProblem(start, end, { maxHours = MAX_RESERVATION_HOURS, subject = 'El apartado' } = {}) {
  if (toMinutes(start) % SLOT_MINUTES !== 0 || toMinutes(end) % SLOT_MINUTES !== 0) {
    return `${subject} debe empezar y terminar en horas exactas (por ejemplo, 09:00)`;
  }
  if (start < COURT_HOURS.open || end > COURT_HOURS.close) {
    return `Las canchas se apartan de ${COURT_HOURS.open} a ${COURT_HOURS.close}`;
  }
  const hours = (toMinutes(end) - toMinutes(start)) / 60;
  if (hours < MIN_RESERVATION_HOURS || hours > maxHours) {
    return `${subject} debe durar de ${MIN_RESERVATION_HOURS} a ${maxHours} horas`;
  }
  return null;
}

// Texto listo para mostrar del lugar de un partido: "UVAQ · Cancha de fútbol", "UVAQ · Auditorio",
// "UVAQ · {location}", "Externo · {location}" o solo "Externo". courtName: el nombre de su cancha (o null).
function venueLabel({ venue_type, location, courtName }) {
  const join = (place, detail) => (detail ? `${place} · ${detail}` : place);
  switch (venue_type) {
    case VENUE_TYPES.COURT.value:
      return join(VENUE_PLACES.UVAQ, courtName || VENUE_TYPES.COURT.label); // la cancha se borró: "UVAQ · Cancha"
    case VENUE_TYPES.AUDITORIUM.value:
      return join(VENUE_PLACES.UVAQ, VENUE_TYPES.AUDITORIUM.label);
    case VENUE_TYPES.UVAQ_OTHER.value:
      return join(VENUE_PLACES.UVAQ, location);
    default:
      return join(VENUE_PLACES.EXTERNAL, location);
  }
}

module.exports = {
  SPORTS,
  SPORT_TYPES,
  VENUE_TYPES,
  VENUE_TYPE_VALUES,
  DEFAULT_VENUE_TYPE,
  VENUE_PLACES,
  GAME_STATUS,
  RESERVATION_STATUS,
  GAME_WHEN,
  SPORTS_MANAGER_ROLES,
  COURT_HOURS,
  COURT_DAYS,
  CLOSED_DAY_MESSAGE,
  SLOT_MINUTES,
  MIN_RESERVATION_HOURS,
  MAX_RESERVATION_HOURS,
  MAX_ADVANCE_DAYS,
  MAX_PENDING_PER_USER,
  MAX_GAME_HOURS,
  MAX_SCHEDULE_DAYS,
  AUTO_REJECT_REASON,
  GAME_AUTO_REJECT_REASON,
  GAME_OVERRIDE_REASON,
  FUTURE_RESULT_MESSAGE,
  MIN_TITLE,
  MAX_TITLE,
  MAX_TEAM,
  MIN_LOCATION,
  MAX_LOCATION,
  MAX_DESCRIPTION,
  MAX_SCORE,
  MIN_COURT_NAME,
  MAX_COURT_NAME,
  MIN_PURPOSE,
  MAX_PURPOSE,
  MIN_REASON,
  MAX_REASON,
  DEFAULT_PAGE_SIZE,
  MAX_PAGE_SIZE,
  DEFAULT_COURTS,
  SPORTS_EVENTS,
  toMinutes,
  addHours,
  overlaps,
  slotProblem,
  gamePurpose,
  venueLabel,
};
