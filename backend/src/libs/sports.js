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

// Horario de las canchas: bloques de 1 hora; un apartado dura de 1 a 3 horas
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
// Un partido con cancha y hora aparta la cancha solo, por 2 horas (o menos si la cancha cierra antes)
const GAME_RESERVATION_HOURS = 2;
const MAX_SCHEDULE_DAYS = 14; // rango máximo de GET /sports/courts/:id/schedule

// Motivo con que se rechazan solas las solicitudes pendientes que chocan con una que se aprobó
const AUTO_REJECT_REASON = 'Horario ocupado';

// Cargar el marcador (status = finished) de un partido con fecha futura → 400
const FUTURE_RESULT_MESSAGE = 'Solo puedes cargar el resultado de partidos que ya se jugaron o son hoy';

// Límites (los valida el controller)
const MIN_TITLE = 3;
const MAX_TITLE = 200;
const MAX_TEAM = 100;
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

// Fin del apartado automático de un partido que empieza a las start: GAME_RESERVATION_HOURS después, sin pasar del
// cierre. null si start no sirve para apartar (no es una hora exacta o está fuera del horario de las canchas).
function gameReservationEnd(start) {
  if (toMinutes(start) % SLOT_MINUTES !== 0 || start < COURT_HOURS.open || start >= COURT_HOURS.close) return null;
  const end = addHours(start, GAME_RESERVATION_HOURS);
  return end > COURT_HOURS.close ? COURT_HOURS.close : end;
}

// Mensaje del primer problema del bloque start-end ('HH:MM'), o null si cumple el horario de las canchas:
// horas exactas, dentro de COURT_HOURS y de 1 a 3 horas.
function slotProblem(start, end) {
  if (toMinutes(start) % SLOT_MINUTES !== 0 || toMinutes(end) % SLOT_MINUTES !== 0) {
    return 'El apartado debe empezar y terminar en horas exactas (por ejemplo, 09:00)';
  }
  if (start < COURT_HOURS.open || end > COURT_HOURS.close) {
    return `Las canchas se apartan de ${COURT_HOURS.open} a ${COURT_HOURS.close}`;
  }
  const hours = (toMinutes(end) - toMinutes(start)) / 60;
  if (hours < MIN_RESERVATION_HOURS || hours > MAX_RESERVATION_HOURS) {
    return `El apartado debe durar de ${MIN_RESERVATION_HOURS} a ${MAX_RESERVATION_HOURS} horas`;
  }
  return null;
}

module.exports = {
  SPORTS,
  SPORT_TYPES,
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
  GAME_RESERVATION_HOURS,
  MAX_SCHEDULE_DAYS,
  AUTO_REJECT_REASON,
  FUTURE_RESULT_MESSAGE,
  MIN_TITLE,
  MAX_TITLE,
  MAX_TEAM,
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
  gameReservationEnd,
};
