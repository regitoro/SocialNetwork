import { formatDateLabel, formatItemTime } from '../../utils/calendarDates.js'
import { endOf } from '../../utils/calendarPrint.js'

// Lista detallada para imprimir (vista de impresión del calendario institucional). Empieza en una hoja nueva
// (.print-list en index.css: break-before: page) y cada día evita partirse entre dos hojas (.print-day).
// groups: [{ date, events }] de groupEventsByDay; categoryOf(event) → { code, name, color };
// descriptions: Map(id → descripción) (llegan después, con GET /calendar/events/:id).
function PrintEventList({ monthLabel, groups, categoryOf, descriptions, descriptionsLoading, footer }) {
  return (
    <section className="print-list">
      <h2 className="mb-2 border-b-2 border-neutral-900 pb-1 text-[14pt] font-bold">Detalle de eventos · {monthLabel}</h2>
      {descriptionsLoading && <p className="mb-2 text-[8pt] text-neutral-600 italic print:hidden">Cargando las descripciones...</p>}

      <div className="space-y-2.5">
        {groups.map(({ date, events }) => (
          <div key={date} className="print-day">
            <h3 className="mb-1 bg-neutral-200 px-1.5 py-0.5 text-[10pt] font-bold first-letter:uppercase">{formatDateLabel(date)}</h3>
            <ul className="divide-y divide-neutral-300">
              {events.map((event) => {
                const category = categoryOf(event)
                const description = descriptions.get(event.id)
                const multiDay = endOf(event) !== event.date
                return (
                  <li key={event.id} className="flex gap-3 py-1 text-[9pt]">
                    <span className="w-20 shrink-0 font-semibold">{formatItemTime(event)}</span>
                    <div className="min-w-0 flex-1">
                      <p className="font-bold">{event.title}</p>
                      <p className="flex flex-wrap items-center gap-x-3 text-[8pt] text-neutral-700">
                        <span className="flex items-center gap-1">
                          <span className="inline-block size-2.5 rounded-sm" style={{ backgroundColor: category.color }} aria-hidden="true" />
                          <span className="font-bold">{category.code}</span> {category.name}
                        </span>
                        {multiDay && (
                          <span>
                            Del {formatDateLabel(event.date, { weekday: false, year: false })} al{' '}
                            {formatDateLabel(endOf(event), { weekday: false })}
                          </span>
                        )}
                        {event.location && <span>Lugar: {event.location}</span>}
                      </p>
                      {description && <p className="mt-0.5 text-[8pt] whitespace-pre-line text-neutral-800">{description}</p>}
                    </div>
                  </li>
                )
              })}
            </ul>
          </div>
        ))}
      </div>

      <p className="mt-4 text-right text-[7pt] text-neutral-600">{footer}</p>
    </section>
  )
}

export default PrintEventList
