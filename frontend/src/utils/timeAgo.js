// Fechas relativas en español sin librerías: "ahora", "hace 5 min", "hace 2 h", "ayer", "hace 3 días"...
// Minutos y horas en formato corto; de días en adelante en formato largo ("hace 3 m" se confundiría con minutos).
const shortFormat = new Intl.RelativeTimeFormat('es', { numeric: 'auto', style: 'short' })
const longFormat = new Intl.RelativeTimeFormat('es', { numeric: 'auto' })

const MINUTE = 60
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR
const WEEK = 7 * DAY
const MONTH = 30 * DAY
const YEAR = 365 * DAY

export function timeAgo(date) {
  const seconds = Math.round((new Date(date).getTime() - Date.now()) / 1000) // negativo = pasado
  const elapsed = Math.abs(seconds)

  if (elapsed < MINUTE) return 'ahora'
  if (elapsed < HOUR) return shortFormat.format(Math.round(seconds / MINUTE), 'minute')
  if (elapsed < DAY) return shortFormat.format(Math.round(seconds / HOUR), 'hour')
  if (elapsed < WEEK) return longFormat.format(Math.round(seconds / DAY), 'day')
  if (elapsed < MONTH) return longFormat.format(Math.round(seconds / WEEK), 'week')
  if (elapsed < YEAR) return longFormat.format(Math.round(seconds / MONTH), 'month')
  return longFormat.format(Math.round(seconds / YEAR), 'year')
}

// Mes y año: "noviembre de 2026" (ej. "Se unió en noviembre de 2026")
export function formatMonthYear(date) {
  return new Date(date).toLocaleDateString('es-MX', { month: 'long', year: 'numeric' })
}

// Fecha completa para el tooltip: "12 de noviembre de 2026, 17:42"
export function formatDateTime(date) {
  return new Date(date).toLocaleString('es-MX', { dateStyle: 'long', timeStyle: 'short' })
}
