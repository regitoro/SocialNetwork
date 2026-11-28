import { MAX_EVENTS_PER_DAY, eventsOn, monthWeeks } from '../../utils/calendarPrint.js'

const WEEKDAYS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo']

// Cuadrícula de un mes para imprimir (vista de impresión del calendario institucional), sin FullCalendar.
// - Lunes a domingo; de 4 a 6 semanas que se reparten el alto disponible (flex-1), así siempre cabe en una hoja.
// - Cada evento: barra del color de su categoría, etiqueta corta (para impresoras de blanco y negro), hora y título
//   recortado. Los de varios días salen en cada día que abarcan, con "(continúa)" después del primero.
// - Máximo MAX_EVENTS_PER_DAY por día; los demás → "+N más (ver lista)".
// - Los días de otros meses van vacíos y atenuados.
// month: 'YYYY-MM'; events: los del mes (GET /calendar/events); categoryOf(event) → { code, name, color }.
function PrintMonthGrid({ month, events, categoryOf }) {
  const weeks = monthWeeks(month)

  return (
    <div
      className="grid min-h-0 flex-1 grid-cols-7 border-t border-l border-neutral-500"
      style={{ gridTemplateRows: `auto repeat(${weeks.length}, minmax(0, 1fr))` }}
    >
      {WEEKDAYS.map((weekday) => (
        <div
          key={weekday}
          className="border-r border-b border-neutral-500 bg-neutral-200 px-1 py-0.5 text-center text-[8pt] font-bold uppercase"
        >
          {weekday}
        </div>
      ))}

      {weeks.flat().map(({ date, inMonth }) => {
        if (!inMonth) return <div key={date} className="border-r border-b border-neutral-500 bg-neutral-100" aria-hidden="true" />

        const dayEvents = eventsOn(events, date)
        const shown = dayEvents.slice(0, MAX_EVENTS_PER_DAY)
        const hidden = dayEvents.length - shown.length
        return (
          <div key={date} className="flex min-h-0 min-w-0 flex-col overflow-hidden border-r border-b border-neutral-500 px-1 py-0.5">
            <p className="text-right text-[9pt] leading-tight font-bold">{Number(date.slice(8))}</p>
            <ul className="min-w-0 space-y-px">
              {shown.map(({ event, continues }) => {
                const category = categoryOf(event)
                return (
                  <li key={event.id} className="flex min-w-0 items-stretch gap-1 text-[7pt] leading-[1.25]">
                    <span className="w-1 shrink-0 rounded-sm" style={{ backgroundColor: category.color }} aria-hidden="true" />
                    <span className="min-w-0 truncate">
                      <span className="font-bold">{category.code}</span>
                      {/* "(continúa)" va antes del título para que no se pierda si el título se recorta */}
                      {continues ? <span className="italic"> (continúa)</span> : event.time && <span className="font-semibold"> {event.time}</span>}{' '}
                      {event.title}
                    </span>
                  </li>
                )
              })}
            </ul>
            {hidden > 0 && <p className="mt-auto text-[6.5pt] leading-tight font-semibold italic">+{hidden} más (ver lista)</p>}
          </div>
        )
      })}
    </div>
  )
}

export default PrintMonthGrid
