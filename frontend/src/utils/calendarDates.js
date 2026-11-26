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
