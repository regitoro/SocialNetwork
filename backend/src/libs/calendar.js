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
});

// Colores fijos (las categorías tienen el suyo)
const TASK_COLOR = '#0EA5E9';
const GROUP_EVENT_COLOR = '#14B8A6';
const DEFAULT_CATEGORY_COLOR = '#3B82F6'; // también el color de un evento escolar sin categoría

// Categorías iniciales (las crea el seed, de forma idempotente)
const DEFAULT_CATEGORIES = Object.freeze([
  { name: 'Académico', color: '#3B82F6' },
  { name: 'Exámenes', color: '#EF4444' },
  { name: 'Cultural', color: '#A855F7' },
  { name: 'Deportivo', color: '#22C55E' },
  { name: 'Administrativo', color: '#F59E0B' },
  { name: 'Otro', color: '#6B7280' },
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
const COLOR_REGEX = /^#[0-9A-Fa-f]{6}$/;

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

// date + days → 'YYYY-MM-DD' (en UTC, sin zona horaria de por medio)
function addDays(date, days) {
  const [year, month, day] = date.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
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
  TASK_COLOR,
  GROUP_EVENT_COLOR,
  DEFAULT_CATEGORY_COLOR,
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
  COLOR_REGEX,
  isValidDate,
  today,
  addDays,
  daysBetween,
  formatTime,
};
