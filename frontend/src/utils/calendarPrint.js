import { addDays, monthRange, startOfWeek } from './calendarDates.js'

// Funciones puras de la vista de impresión del calendario institucional (pages/InstitutionalCalendarPrint.jsx).
// Todas las fechas son texto 'YYYY-MM-DD' (ver utils/calendarDates.js): nunca se convierten con new Date().

export const MAX_EVENTS_PER_DAY = 3 // en la cuadrícula; los demás → "+N más (ver lista)"
export const UNCATEGORIZED_KEY = 'none' // eventos sin categoría (usan el color por defecto que manda el backend)
export const UNCATEGORIZED = Object.freeze({ name: 'Sin categoría', code: 'S/C' })

// Quita acentos y deja solo letras y números en mayúsculas: "Exámenes" → "EXAMENES"
const normalize = (text) =>
  text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toUpperCase()

// Opciones de etiqueta para un nombre, de la preferida a la menos preferida:
// 1) las 3 primeras letras ("Exámenes" → EXA), 2) con 3 palabras o más, sus iniciales ("Día del maestro" → DDM);
// con 2, la inicial de la primera y 2 letras de la segunda ("Feria cultural" → FCU), 3) las 2 primeras letras + otra
// letra del nombre (EXM, EXE...).
function codeCandidates(name) {
  const words = normalize(name).split(/[^A-Z0-9]+/).filter(Boolean)
  const letters = words.join('')
  const candidates = []
  if (letters.length >= 3) candidates.push(letters.slice(0, 3))
  if (words.length >= 3) candidates.push(words.slice(0, 3).map((w) => w[0]).join(''))
  else if (words.length === 2 && words[1].length >= 2) candidates.push(words[0][0] + words[1].slice(0, 2))
  for (let i = 3; i < letters.length; i++) candidates.push(letters.slice(0, 2) + letters[i])
  if (candidates.length === 0) candidates.push((letters || 'CAT').padEnd(3, 'X'))
  return candidates
}

// Etiqueta corta y ÚNICA de cada categoría (para distinguirlas en una impresora de blanco y negro).
// categories: [{ id, name }] → Map(id → 'EXA'). Se recorren por id para que la etiqueta de una categoría no cambie
// de un mes a otro. Si todas las opciones ya están ocupadas, se agrega un número (EXA2).
export function buildCategoryCodes(categories) {
  const used = new Set([UNCATEGORIZED.code])
  const codes = new Map()
  for (const category of [...categories].sort((a, b) => a.id - b.id)) {
    const candidates = codeCandidates(category.name)
    let code = candidates.find((c) => !used.has(c))
    for (let n = 2; !code; n++) if (!used.has(`${candidates[0]}${n}`)) code = `${candidates[0]}${n}`
    used.add(code)
    codes.set(category.id, code)
  }
  return codes
}

// Semanas del mes, de lunes a domingo: [[{ date, inMonth }, ...7], ...] (de 4 a 6 semanas)
export function monthWeeks(month) {
  const { first, last } = monthRange(month)
  const weeks = []
  for (let monday = startOfWeek(first); monday <= last; monday = addDays(monday, 7)) {
    weeks.push(Array.from({ length: 7 }, (_, i) => {
      const date = addDays(monday, i)
      return { date, inMonth: date >= first && date <= last }
    }))
  }
  return weeks
}

// Último día de un evento (los de un solo día no tienen end_date)
export const endOf = (event) => event.end_date ?? event.date

// Orden dentro de un día y en la lista: por fecha de inicio, luego los de todo el día, luego por hora y título
export function compareEvents(a, b) {
  if (a.date !== b.date) return a.date < b.date ? -1 : 1
  if ((a.time ?? '') !== (b.time ?? '')) return (a.time ?? '') < (b.time ?? '') ? -1 : 1
  return a.title.localeCompare(b.title, 'es')
}

// Eventos de un día (los de varios días aparecen en cada día que abarcan) → [{ event, continues }]
// continues: el evento empezó antes de este día → "(continúa)"
export function eventsOn(events, date) {
  return events
    .filter((event) => event.date <= date && endOf(event) >= date)
    .sort(compareEvents)
    .map((event) => ({ event, continues: event.date < date }))
}

// Lista detallada: los eventos del mes agrupados por el día en que se ven por primera vez en el mes (su fecha de
// inicio, o el día 1 si empezó el mes anterior) → [{ date, events }] en orden
export function groupEventsByDay(events, month) {
  const { first } = monthRange(month)
  const groups = new Map()
  for (const event of [...events].sort(compareEvents)) {
    const date = event.date < first ? first : event.date
    if (!groups.has(date)) groups.set(date, [])
    groups.get(date).push(event)
  }
  return [...groups.entries()].sort(([a], [b]) => (a < b ? -1 : 1)).map(([date, list]) => ({ date, events: list }))
}
