// Fechas del chat: separadores por día ("Hoy", "Ayer", "12 de noviembre") y hora de cada mensaje.

const dayFormat = new Intl.DateTimeFormat('es-MX', { day: 'numeric', month: 'long' })
const dayWithYearFormat = new Intl.DateTimeFormat('es-MX', { day: 'numeric', month: 'long', year: 'numeric' })
const timeFormat = new Intl.DateTimeFormat('es-MX', { hour: '2-digit', minute: '2-digit' })

// ¿Las dos fechas son del mismo día (en la hora local)?
export function isSameDay(a, b) {
  const dateA = new Date(a)
  const dateB = new Date(b)
  return (
    dateA.getFullYear() === dateB.getFullYear() &&
    dateA.getMonth() === dateB.getMonth() &&
    dateA.getDate() === dateB.getDate()
  )
}

// "Hoy", "Ayer", "12 de noviembre" (o "12 de noviembre de 2025" si no es de este año)
export function formatDayLabel(date) {
  const value = new Date(date)
  const now = new Date()
  const yesterday = new Date(now)
  yesterday.setDate(now.getDate() - 1)

  if (isSameDay(value, now)) return 'Hoy'
  if (isSameDay(value, yesterday)) return 'Ayer'
  return value.getFullYear() === now.getFullYear() ? dayFormat.format(value) : dayWithYearFormat.format(value)
}

// Hora de un mensaje: "17:42"
export function formatMessageTime(date) {
  return timeFormat.format(new Date(date))
}
