import { CalendarDays, Loader2 } from 'lucide-react'
import { EVENT_KINDS } from '../../constants/calendar.js'
import { formatDateLabel, formatItemTime, today } from '../../utils/calendarDates.js'

// Lista compacta de próximos elementos del calendario (GET /calendar/upcoming), agrupados por día.
// La usan el panel "Próximos 7 días" de /calendario y el bloque "Próximos eventos" del Feed.
// items: [item] ya ordenados. onItemClick(item) (opcional): al tocar uno.
function UpcomingList({ items, loading, error, onItemClick, emptyText = 'No tienes nada en los próximos días.' }) {
  if (loading) {
    return (
      <p className="flex items-center gap-2 py-3 text-sm text-gray-500">
        <Loader2 className="size-4 animate-spin" aria-hidden="true" />
        Cargando...
      </p>
    )
  }
  if (error) return <p className="py-3 text-sm text-red-600">{error}</p>
  if (items.length === 0) {
    return (
      <p className="flex items-center gap-2 py-3 text-sm text-gray-500">
        <CalendarDays className="size-4" aria-hidden="true" />
        {emptyText}
      </p>
    )
  }

  // Un evento de varios días que ya empezó se agrupa en "hoy"
  const now = today()
  const byDay = new Map()
  items.forEach((item) => {
    const day = item.date < now ? now : item.date
    byDay.set(day, [...(byDay.get(day) ?? []), item])
  })

  return (
    <div className="space-y-3">
      {[...byDay].map(([day, dayItems]) => (
        <section key={day}>
          <h3 className="mb-1 text-xs font-semibold text-gray-500 first-letter:uppercase">
            {day === now ? 'Hoy' : formatDateLabel(day, { year: false })}
          </h3>
          <ul className="space-y-1">
            {dayItems.map((item) => (
              <li key={`${item.kind}-${item.id}`}>
                <button
                  type="button"
                  onClick={() => onItemClick?.(item)}
                  className="flex w-full items-start gap-2 rounded-lg px-2 py-1.5 text-left hover:bg-white/[0.04]"
                >
                  {/* Como en el calendario: los eventos con color sólido, las tareas solo con el borde */}
                  <span
                    className="mt-1.5 size-2.5 shrink-0 rounded-full"
                    style={item.kind === EVENT_KINDS.TASK ? { border: `2px solid ${item.color}` } : { backgroundColor: item.color }}
                    aria-hidden="true"
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-gray-900">{item.title}</span>
                    <span className="block truncate text-xs text-gray-500">
                      {formatItemTime(item)}
                      {item.group && ` · ${item.group.name}`}
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  )
}

export default UpcomingList
