import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { ArrowLeft, ChevronLeft, ChevronRight, Loader2, Printer, RefreshCw } from 'lucide-react'
import * as calendarApi from '../api/calendar.js'
import { getErrorMessage } from '../api/axios.js'
import { APP_NAME } from '../constants/app.js'
import { institutionalCalendarPath } from '../constants/calendar.js'
import { addMonths, currentTime, formatDateLabel, formatMonthLabel, isValidMonth, monthOf, monthRange, today } from '../utils/calendarDates.js'
import { UNCATEGORIZED, buildCategoryCodes, groupEventsByDay } from '../utils/calendarPrint.js'
import PrintMonthGrid from '../components/calendar/PrintMonthGrid.jsx'
import PrintEventList from '../components/calendar/PrintEventList.jsx'

const DETAIL_CONCURRENCY = 6 // detalles (descripción) que se piden a la vez

// GET /calendar/events no trae la descripción (solo el detalle GET /calendar/events/:id). Se piden los detalles de
// los eventos del mes, de DETAIL_CONCURRENCY en DETAIL_CONCURRENCY, solo para la lista detallada. Si uno falla, ese
// evento sale sin descripción. → Map(id → descripción)
async function loadDescriptions(events, isCancelled) {
  const descriptions = new Map()
  const queue = [...events]
  const worker = async () => {
    while (queue.length > 0 && !isCancelled()) {
      const event = queue.shift()
      try {
        const detail = await calendarApi.getEvent(event.id)
        if (detail.description) descriptions.set(event.id, detail.description)
      } catch {
        // sin descripción
      }
    }
  }
  await Promise.all(Array.from({ length: DETAIL_CONCURRENCY }, worker))
  return descriptions
}

// Página /calendario/institucional/imprimir?mes=YYYY-MM: el calendario institucional de un mes como hoja tamaño
// carta horizontal, para imprimirlo o guardarlo como PDF (con el diálogo de impresión del navegador).
// - Sin el layout de la app (está fuera de MainLayout, pero dentro de ProtectedRoute: requiere sesión).
// - Hoja 1: encabezado, cuadrícula del mes (PrintMonthGrid), leyenda con TODAS las categorías y pie.
// - Hoja 2 en adelante: la lista detallada (PrintEventList), si el mes tiene eventos.
// - La barra de arriba solo se ve en pantalla (print:hidden). Los estilos de impresión están en index.css
//   (@page y .print-sheet).
// Fechas siempre como texto 'YYYY-MM-DD' (utils/calendarDates.js).
function InstitutionalCalendarPrint() {
  const [searchParams, setSearchParams] = useSearchParams()
  const monthParam = searchParams.get('mes')
  const month = isValidMonth(monthParam) ? monthParam : monthOf(today())
  const monthLabel = formatMonthLabel(month)

  const [reloadKey, setReloadKey] = useState(0)
  const requestKey = `${month}#${reloadKey}`
  const [loaded, setLoaded] = useState({ key: null, events: [], categories: [], error: '' })
  const [details, setDetails] = useState({ key: null, descriptions: new Map() })

  // El título del documento es el nombre con el que el navegador guarda el PDF
  useEffect(() => {
    const previous = document.title
    document.title = `Calendario institucional - ${monthLabel}`
    return () => {
      document.title = previous
    }
  }, [monthLabel])

  // Eventos del mes (los de varios días que tocan el mes también llegan) + todas las categorías; luego las descripciones
  useEffect(() => {
    let cancelled = false
    const { first, last } = monthRange(month)
    Promise.all([calendarApi.getEvents({ from: first, to: last }), calendarApi.getCategories()]).then(
      ([events, categories]) => {
        if (cancelled) return
        setLoaded({ key: requestKey, events, categories, error: '' })
        loadDescriptions(events, () => cancelled).then((descriptions) => {
          if (!cancelled) setDetails({ key: requestKey, descriptions })
        })
      },
      (err) => {
        if (!cancelled) setLoaded({ key: requestKey, events: [], categories: [], error: getErrorMessage(err) })
      },
    )
    return () => {
      cancelled = true
    }
  }, [month, requestKey])

  const loading = loaded.key !== requestKey
  const detailsLoading = !loading && !loaded.error && details.key !== requestKey
  const { events, categories } = loaded

  const codes = useMemo(() => buildCategoryCodes(categories), [categories])
  // Datos de la categoría de un evento para pintarlo: { code, name, color }
  const categoryOf = useCallback(
    (event) =>
      event.category
        ? { code: codes.get(event.category.id) ?? '?', name: event.category.name, color: event.color }
        : { ...UNCATEGORIZED, color: event.color },
    [codes],
  )
  // Leyenda: todas las categorías (aunque no tengan eventos este mes) y "Sin categoría" si algún evento no tiene
  const legend = useMemo(() => {
    const items = categories.map((c) => ({ key: c.id, code: codes.get(c.id), name: c.name, color: c.color }))
    const loose = events.find((e) => !e.category)
    if (loose) items.push({ key: 'none', ...UNCATEGORIZED, color: loose.color })
    return items
  }, [categories, codes, events])
  const groups = useMemo(() => groupEventsByDay(events, month), [events, month])

  const goToMonth = (delta) => setSearchParams({ mes: addMonths(month, delta) }, { replace: true })
  const generatedAt = `${formatDateLabel(today(), { weekday: false })} a las ${currentTime()}`
  const footer = `Generado el ${generatedAt} desde ${APP_NAME}`
  const canPrint = !loading && !detailsLoading && !loaded.error

  return (
    <div className="min-h-screen bg-neutral-300 print:min-h-0 print:bg-white">
      {/* Barra de pantalla: no se imprime */}
      <header className="sticky top-0 z-10 border-b border-gray-200 bg-surface shadow-sm print:hidden">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-3 px-4 py-3">
          <Link
            to={institutionalCalendarPath(month)}
            className="flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-100"
          >
            <ArrowLeft className="size-4" aria-hidden="true" />
            Volver
          </Link>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => goToMonth(-1)}
              aria-label="Mes anterior"
              title="Mes anterior"
              className="rounded-full p-2 text-gray-600 hover:bg-gray-100"
            >
              <ChevronLeft className="size-5" aria-hidden="true" />
            </button>
            <p className="min-w-36 text-center font-semibold text-gray-900" aria-live="polite">
              {monthLabel}
            </p>
            <button
              type="button"
              onClick={() => goToMonth(1)}
              aria-label="Mes siguiente"
              title="Mes siguiente"
              className="rounded-full p-2 text-gray-600 hover:bg-gray-100"
            >
              <ChevronRight className="size-5" aria-hidden="true" />
            </button>
          </div>
          <div className="ml-auto flex flex-col items-end gap-1">
            <button
              type="button"
              onClick={() => window.print()}
              disabled={!canPrint}
              className="flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white hover:bg-primary-dark disabled:cursor-wait disabled:opacity-60"
            >
              {canPrint ? <Printer className="size-4" aria-hidden="true" /> : <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
              {canPrint ? 'Imprimir o guardar como PDF' : 'Preparando...'}
            </button>
            <p className="text-xs text-gray-500">Para descargarlo, elige &quot;Guardar como PDF&quot; en el diálogo de impresión</p>
          </div>
        </div>
      </header>

      <main className="py-6 print:py-0">
        {loaded.error && !loading ? (
          <div role="alert" className="mx-auto flex max-w-xl items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            <span>No se pudo cargar el calendario. {loaded.error}</span>
            <button type="button" onClick={() => setReloadKey((k) => k + 1)} className="flex shrink-0 items-center gap-1.5 font-semibold hover:underline">
              <RefreshCw className="size-4" aria-hidden="true" />
              Reintentar
            </button>
          </div>
        ) : (
          <div className={`print-sheet ${loading ? 'opacity-60' : ''}`} aria-busy={loading}>
            {/* Hoja 1: encabezado, cuadrícula, leyenda y pie (alto fijo para que quepa completa en una hoja) */}
            <section className="print-page flex flex-col">
              <div className="mb-2 flex items-end justify-between gap-4 border-b-2 border-neutral-900 pb-1.5">
                <div>
                  <p className="text-[9pt] font-semibold tracking-wide text-neutral-600 uppercase">{APP_NAME}</p>
                  <h1 className="text-[18pt] leading-tight font-bold">Calendario institucional</h1>
                </div>
                <p className="text-[20pt] leading-none font-bold">{monthLabel}</p>
              </div>

              {!loading && events.length === 0 && (
                <p className="mb-2 rounded border border-neutral-400 bg-neutral-100 px-2 py-1 text-center text-[9pt] font-medium">
                  No hay eventos institucionales este mes
                </p>
              )}

              <PrintMonthGrid month={month} events={events} categoryOf={categoryOf} />

              <div className="mt-2 border-t border-neutral-400 pt-1.5">
                <p className="mb-1 text-[8pt] font-bold uppercase">Leyenda</p>
                <ul className="flex flex-wrap gap-x-4 gap-y-1 text-[8pt]">
                  {legend.map((item) => (
                    <li key={item.key} className="flex items-center gap-1.5">
                      <span className="inline-block size-3 rounded-sm border border-neutral-900/30" style={{ backgroundColor: item.color }} />
                      <span className="font-bold">{item.code}</span>
                      <span>{item.name}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <p className="mt-auto pt-1 text-right text-[7pt] text-neutral-600">{footer}</p>
            </section>

            {/* Hoja 2 en adelante: lista detallada (solo si hay eventos) */}
            {groups.length > 0 && (
              <PrintEventList
                monthLabel={monthLabel}
                groups={groups}
                categoryOf={categoryOf}
                descriptions={details.descriptions}
                descriptionsLoading={detailsLoading}
                footer={footer}
              />
            )}
          </div>
        )}
      </main>
    </div>
  )
}

export default InstitutionalCalendarPrint
