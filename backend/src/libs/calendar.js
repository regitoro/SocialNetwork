const { ROLES } = require('./roles');

// Constantes y fechas del calendario. Úsalas siempre desde aquí, nunca escritas a mano
// (el frontend tiene las mismas en src/constants/calendar.js y src/utils/calendarDates.js).
// No requiere ningún modelo para evitar dependencias circulares (los modelos la importan).
//
// FECHAS: event_date y end_date son DATEONLY y se manejan SIEMPRE como texto 'YYYY-MM-DD' (nunca con new Date()
// sobre la fecha guardada: un evento del 25 podría aparecer el 24 por la zona horaria). Las cuentas con fechas de
// aquí trabajan en UTC solo de forma interna y siempre devuelven texto.

// Zona horaria de la institución: define qué día es "hoy"
const TIME_ZONE = 'America/Mexico_City';

// Qué es cada elemento del calendario personal
const EVENT_KINDS = Object.freeze({
  SCHOOL: 'school', // evento escolar (global) que el usuario agregó
  GROUP: 'group', // evento de un grupo donde es miembro activo (aparece solo)
  TASK: 'task', // tarea personal
  RESERVATION: 'reservation', // apartado de cancha APROBADO del usuario (Deportes; no se edita desde el calendario)
});

// --- Colores: TRES paletas que no comparten ningún color (así nunca se confunde una tarea con un evento) ---
// Siempre en mayúsculas '#RRGGBB'. El frontend no las tiene escritas: las pide a GET /calendar/colors.
// test-calendar.js comprueba que no se repiten entre sí.

// Categorías de los eventos escolares (calendar_categories.color solo acepta estos)
const CATEGORY_COLORS = Object.freeze([
  '#2563EB', // azul
  '#DC2626', // rojo
  '#9333EA', // morado
  '#16A34A', // verde
  '#EA580C', // naranja
  '#DB2777', // rosa
  '#CA8A04', // amarillo
  '#92400E', // café
  '#475569', // gris
  '#65A30D', // lima
]);

// Tareas personales (user_calendar.color solo acepta estos; se pintan con borde y fondo claro)
const TASK_COLORS = Object.freeze([
  '#0EA5E9', // celeste
  '#6366F1', // índigo
  '#F43F5E', // coral
  '#C026D3', // fucsia
]);
const DEFAULT_TASK_COLOR = TASK_COLORS[0];

// Color reservado para los eventos de grupo
const GROUP_EVENT_COLOR = '#0D9488'; // verde azulado

// Color reservado para los apartados de canchas (Deportes)
const RESERVATION_COLOR = '#1E3A8A'; // azul marino

// Color por defecto de una categoría nueva y de un evento escolar sin categoría
const DEFAULT_CATEGORY_COLOR = CATEGORY_COLORS[0];

// Nombre de cada color, para la interfaz (aria-label y title de los selectores)
const COLOR_NAMES = Object.freeze({
  '#2563EB': 'Azul',
  '#DC2626': 'Rojo',
  '#9333EA': 'Morado',
  '#16A34A': 'Verde',
  '#EA580C': 'Naranja',
  '#DB2777': 'Rosa',
  '#CA8A04': 'Amarillo',
  '#92400E': 'Café',
  '#475569': 'Gris',
  '#65A30D': 'Lima',
  '#0EA5E9': 'Celeste',
  '#6366F1': 'Índigo',
  '#F43F5E': 'Coral',
  '#C026D3': 'Fucsia',
  '#0D9488': 'Verde azulado',
  '#1E3A8A': 'Azul marino',
});

// Categorías iniciales (las crea el seed, de forma idempotente), con colores de CATEGORY_COLORS
const DEFAULT_CATEGORIES = Object.freeze([
  { name: 'Académico', color: '#2563EB' },
  { name: 'Exámenes', color: '#DC2626' },
  { name: 'Cultural', color: '#9333EA' },
  { name: 'Deportivo', color: '#16A34A' },
  { name: 'Administrativo', color: '#EA580C' },
  { name: 'Otro', color: '#475569' },
]);

// Roles que crean eventos escolares (globales) y que administran las categorías
const SCHOOL_EVENT_CREATOR_ROLES = Object.freeze([ROLES.ADMINISTRATIVO, ROLES.ADMINISTRADOR]);
const CATEGORY_MANAGER_ROLES = SCHOOL_EVENT_CREATOR_ROLES;

const MIN_TITLE = 3;
const MAX_TITLE = 200;
const MAX_DESCRIPTION = 5000;
const MAX_LOCATION = 200;
const MAX_CATEGORY_NAME = 100;
const MAX_RANGE_DAYS = 93; // rango máximo de GET /calendar (un mes con sus semanas de los lados, de sobra)
const DEFAULT_UPCOMING_DAYS = 7;
const MAX_UPCOMING_DAYS = 31;

const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const TIME_REGEX = /^([01]\d|2[0-3]):([0-5]\d)(:00)?$/;

// --- Fechas como texto 'YYYY-MM-DD' ---

// ¿Es una fecha real? (no 2025-02-31)
function isValidDate(value) {
  if (typeof value !== 'string' || !DATE_REGEX.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number);
  const utc = new Date(Date.UTC(year, month - 1, day));
  return utc.getUTCFullYear() === year && utc.getUTCMonth() === month - 1 && utc.getUTCDate() === day;
}

// "Hoy" en la zona horaria de la institución → 'YYYY-MM-DD' (ÚNICO lugar que calcula "hoy")
function today() {
  // en-CA da el formato AAAA-MM-DD
  return new Intl.DateTimeFormat('en-CA', { timeZone: TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit' }).format(
    new Date()
  );
}

// Hora actual en la zona horaria de la institución → 'HH:MM' (ÚNICO lugar que calcula "ahora"; lo usa Deportes
// para no apartar una hora de hoy que ya pasó)
function currentTime() {
  return new Intl.DateTimeFormat('en-GB', { timeZone: TIME_ZONE, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(
    new Date()
  );
}

// date + days → 'YYYY-MM-DD' (en UTC, sin zona horaria de por medio)
function addDays(date, days) {
  const [year, month, day] = date.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
}

// Día de la semana de 'YYYY-MM-DD' (0 = domingo … 6 = sábado), en UTC para que no se mueva
function weekdayOf(date) {
  const [year, month, day] = date.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day)).getUTCDay();
}

// Días de from a to (to - from). Como son 'YYYY-MM-DD', también se pueden comparar como texto (from <= to).
function daysBetween(from, to) {
  const toUtc = (date) => {
    const [year, month, day] = date.split('-').map(Number);
    return Date.UTC(year, month - 1, day);
  };
  return Math.round((toUtc(to) - toUtc(from)) / 86400000);
}

// TIME de PostgreSQL ('HH:MM:SS') → 'HH:MM'; null = todo el día
function formatTime(value) {
  return value ? String(value).slice(0, 5) : null;
}

module.exports = {
  TIME_ZONE,
  EVENT_KINDS,
  CATEGORY_COLORS,
  TASK_COLORS,
  DEFAULT_TASK_COLOR,
  GROUP_EVENT_COLOR,
  RESERVATION_COLOR,
  DEFAULT_CATEGORY_COLOR,
  COLOR_NAMES,
  DEFAULT_CATEGORIES,
  SCHOOL_EVENT_CREATOR_ROLES,
  CATEGORY_MANAGER_ROLES,
  MIN_TITLE,
  MAX_TITLE,
  MAX_DESCRIPTION,
  MAX_LOCATION,
  MAX_CATEGORY_NAME,
  MAX_RANGE_DAYS,
  DEFAULT_UPCOMING_DAYS,
  MAX_UPCOMING_DAYS,
  TIME_REGEX,
  isValidDate,
  today,
  currentTime,
  addDays,
  daysBetween,
  weekdayOf,
  formatTime,
};
