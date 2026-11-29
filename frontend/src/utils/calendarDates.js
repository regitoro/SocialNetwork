// Fechas del calendario. Mismo criterio que el backend (libs/calendar.js):
// event_date y end_date son TEXTO 'YYYY-MM-DD' y así se quedan. Nunca se hace new Date('2026-12-25'): JavaScript lo
// toma como medianoche UTC y en México se vería el 24. Las cuentas de aquí usan Date.UTC y siempre devuelven texto.

export const TIME_ZONE = 'America/Mexico_City'

const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/

const toUtc = (date) => {
  const [year, month, day] = date.split('-').map(Number)
  return new Date(Date.UTC(year, month - 1, day))
}

// ¿Es una fecha real 'YYYY-MM-DD'? (no 2025-02-31)
export function isValidDate(value) {
  if (typeof value !== 'string' || !DATE_REGEX.test(value)) return false
  return toUtc(value).toISOString().slice(0, 10) === value
}

// "Hoy" en la zona horaria de la institución → 'YYYY-MM-DD' (ÚNICO lugar del frontend que calcula "hoy")
export function today() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit' }).format(
    new Date(),
  )
}

// date + days → 'YYYY-MM-DD'
export function addDays(date, days) {
  const utc = toUtc(date)
  utc.setUTCDate(utc.getUTCDate() + days)
  return utc.toISOString().slice(0, 10)
}

// 'YYYY-MM-DD' → "viernes, 25 de diciembre de 2026" (o sin el año con { year: false }).
// Se formatea en UTC para que el día no se mueva.
export function formatDateLabel(date, { weekday = true, year = true } = {}) {
  return new Intl.DateTimeFormat('es-MX', {
    timeZone: 'UTC',
    weekday: weekday ? 'long' : undefined,
    day: 'numeric',
    month: 'long',
    year: year ? 'numeric' : undefined,
  }).format(toUtc(date))
}

// Hora de un elemento: "09:30", "08:00–09:00" (con hora de fin, como los apartados) o "Todo el día"
export function formatItemTime(item) {
  if (!item.time) return 'Todo el día'
  return item.end_time ? `${item.time}–${item.end_time}` : item.time
}

// Fechas y hora de un elemento del calendario: "25 de diciembre de 2026 · 09:30", "1 – 3 de diciembre · Todo el día"
export function formatItemWhen(item) {
  const start = formatDateLabel(item.date, { weekday: !item.end_date })
  const dates = item.end_date ? `${start} al ${formatDateLabel(item.end_date, { weekday: false })}` : start
  return `${dates} · ${formatItemTime(item)}`
}

// Hora actual en la zona horaria de la institución → 'HH:MM' (ÚNICO lugar del frontend que calcula "ahora")
export function currentTime() {
  return new Intl.DateTimeFormat('en-GB', { timeZone: TIME_ZONE, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(
    new Date(),
  )
}

// Lunes de la semana de date → 'YYYY-MM-DD' (las semanas empiezan en lunes, como en el calendario)
export function startOfWeek(date) {
  const weekday = toUtc(date).getUTCDay() // 0 = domingo
  return addDays(date, weekday === 0 ? -6 : 1 - weekday)
}

// 'YYYY-MM-DD' → { weekday: 'lun', day: '30', month: 'nov' } (en UTC para que el día no se mueva)
export function formatDayParts(date) {
  const parts = (options) => new Intl.DateTimeFormat('es-MX', { timeZone: 'UTC', ...options }).format(toUtc(date))
  return {
    weekday: parts({ weekday: 'short' }).replace('.', ''),
    day: parts({ day: 'numeric' }),
    month: parts({ month: 'short' }).replace('.', ''),
  }
}

// Día de la semana de 'YYYY-MM-DD' (0 = domingo … 6 = sábado), en UTC para que no se mueva
export function weekdayOf(date) {
  return toUtc(date).getUTCDay()
}

// --- Meses (texto 'YYYY-MM'), para la vista de impresión del calendario institucional ---

const MONTH_REGEX = /^\d{4}-(0[1-9]|1[0-2])$/

// ¿Es un mes válido 'YYYY-MM'?
export function isValidMonth(value) {
  return typeof value === 'string' && MONTH_REGEX.test(value)
}

// Mes de una fecha: '2026-12-25' → '2026-12'
export function monthOf(date) {
  return date.slice(0, 7)
}

// Primer y último día del mes → { first: '2026-12-01', last: '2026-12-31' }
export function monthRange(month) {
  const first = `${month}-01`
  const [year, monthNumber] = month.split('-').map(Number)
  const nextFirst = monthNumber === 12 ? `${year + 1}-01-01` : `${year}-${String(monthNumber + 1).padStart(2, '0')}-01`
  return { first, last: addDays(nextFirst, -1) }
}

// Mes + delta meses: addMonths('2026-12', 1) → '2027-01'
export function addMonths(month, delta) {
  const [year, monthNumber] = month.split('-').map(Number)
  const index = year * 12 + (monthNumber - 1) + delta
  return `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, '0')}`
}

// '2026-12' → "Diciembre 2026" (en UTC para que el mes no se mueva)
export function formatMonthLabel(month) {
  const name = new Intl.DateTimeFormat('es-MX', { timeZone: 'UTC', month: 'long' }).format(toUtc(`${month}-01`))
  return `${name.charAt(0).toUpperCase()}${name.slice(1)} ${month.slice(0, 4)}`
}

// 'YYYY-MM-DD' → "Nov" (mes abreviado, para la tarjeta de fecha del encabezado del calendario)
export function formatShortMonth(date) {
  const name = new Intl.DateTimeFormat('es-MX', { timeZone: 'UTC', month: 'short' }).format(toUtc(date)).replace('.', '')
  return `${name.charAt(0).toUpperCase()}${name.slice(1)}`
}

// ('2026-11-01', '2026-11-30') → "1 nov – 30 nov 2026"; si cambia de año, "28 dic 2026 – 3 ene 2027"
export function formatRangeLabel(from, to) {
  const format = (date, withYear) =>
    new Intl.DateTimeFormat('es-MX', {
      timeZone: 'UTC',
      day: 'numeric',
      month: 'short',
      year: withYear ? 'numeric' : undefined,
    })
      .format(toUtc(date))
      .replaceAll('.', '')
  if (from === to) return format(from, true)
  return `${format(from, from.slice(0, 4) !== to.slice(0, 4))} – ${format(to, true)}`
}
