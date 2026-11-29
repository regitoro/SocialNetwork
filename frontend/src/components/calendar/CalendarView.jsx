import { useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react'
import FullCalendar from '@fullcalendar/react'
import dayGridPlugin from '@fullcalendar/daygrid'
import listPlugin from '@fullcalendar/list'
import interactionPlugin from '@fullcalendar/interaction'
import esLocale from '@fullcalendar/core/locales/es'
import { Check, ChevronLeft, ChevronRight, Loader2, Search, Square, SquareCheck, X } from 'lucide-react'
import { getErrorMessage } from '../../api/axios.js'
import { EVENT_KINDS } from '../../constants/calendar.js'
import { useDebounce } from '../../hooks/useDebounce.js'
import { MEDIA, useMediaQuery } from '../../hooks/useMediaQuery.js'
import {
  addDays,
  formatDateLabel,
  formatMonthLabel,
  formatRangeLabel,
  formatShortMonth,
  today,
} from '../../utils/calendarDates.js'
import SegmentedControl from '../ui/SegmentedControl.jsx'

const PLUGINS = [dayGridPlugin, listPlugin, interactionPlugin]

// Vistas del selector (todas salen de daygrid y list: no hace falta otro plugin)
const VIEWS = Object.freeze({ MONTH: 'dayGridMonth', WEEK: 'dayGridWeek', DAY: 'dayGridDay', LIST: 'listMonth' })
const VIEW_OPTIONS = [
  { id: VIEWS.MONTH, label: 'Mes' },
  { id: VIEWS.WEEK, label: 'Semana' },
  { id: VIEWS.DAY, label: 'Día' },
  { id: VIEWS.LIST, label: 'Lista' },
]

// '#2563EB' + 0.45 → el mismo color mezclado con blanco (para el texto del chip sobre su fondo tenue: pasa AA)
function lighten(hex, amount) {
  const value = Number.parseInt(hex.slice(1, 7), 16)
  const mix = (channel) => Math.round(channel + (255 - channel) * amount)
  const r = mix((value >> 16) & 255)
  const g = mix((value >> 8) & 255)
  const b = mix(value & 255)
  return `rgb(${r} ${g} ${b})`
}

// Un elemento del backend → un evento de FullCalendar. Las fechas siguen como TEXTO: sin hora, FullCalendar
// las toma como un día completo en la zona del navegador, así que no se mueven de día.
// En un evento de todo el día, el `end` de FullCalendar es EXCLUSIVO: para que "1 al 3" pinte el 3, se manda el 4
// (solo para mostrarlo). Un evento de varios días se pinta como barra de todo el día (la hora se ve en el detalle).
function toCalendarEvent(item) {
  const allDay = !item.time || Boolean(item.end_date)
  return {
    id: calendarEventId(item),
    title: item.title,
    start: allDay ? item.date : `${item.date}T${item.time}`,
    // Con hora de fin (los apartados de canchas) el bloque dura lo que dura el apartado
    end: item.end_date ? addDays(item.end_date, 1) : !allDay && item.end_time ? `${item.date}T${item.end_time}` : undefined,
    allDay,
    ...eventStyle(item),
    extendedProps: { item },
  }
}

// Los ids se repiten entre tipos: la llave es kind + id
const calendarEventId = (item) => `${item.kind}-${item.id}`

// Estilo (ver DESIGN.md → Calendario): los EVENTOS (escolares, de grupo y apartados) son chips con fondo tenue del
// color, borde y texto del color; las TAREAS, solo el borde del color (sin fondo) y una casilla ☐ / ☑.
function eventStyle(item) {
  const isTask = item.kind === EVENT_KINDS.TASK
  return {
    backgroundColor: isTask ? 'transparent' : `${item.color}29`,
    borderColor: isTask ? `${item.color}99` : `${item.color}59`,
    textColor: lighten(item.color, isTask ? 0.6 : 0.45),
    classNames: [isTask && 'fc-task', item.is_completed && 'fc-task-done'].filter(Boolean),
  }
}

// Contenido de cada evento: casilla en las tareas, título recortado, ✓ si el evento escolar ya está en tu calendario
// (item.added) y la hora alineada a la derecha (en la lista no: ya tiene su columna).
function renderContent(arg) {
  const { item } = arg.event.extendedProps
  const isList = arg.view.type.startsWith('list')
  const TaskIcon = item.is_completed ? SquareCheck : Square
  return (
    <span className={`flex min-w-0 items-center gap-1 ${isList ? '' : 'overflow-hidden'}`}>
      {item.kind === EVENT_KINDS.TASK && (
        <>
          <TaskIcon className="size-3.5 shrink-0" aria-hidden="true" />
          <span className="sr-only">{item.is_completed ? 'Tarea completada:' : 'Tarea:'}</span>
        </>
      )}
      <span className={`fc-event-title min-w-0 flex-1 font-medium ${isList ? 'break-words' : 'truncate'}`}>
        {arg.event.title}
      </span>
      {item.added && (
        <>
          <Check className="size-3.5 shrink-0" strokeWidth={3} aria-hidden="true" />
          <span className="sr-only">(en tu calendario)</span>
        </>
      )}
      {!isList && arg.timeText && <span className="shrink-0 tabular-nums opacity-80">{arg.timeText}</span>}
    </span>
  )
}

// Sin acentos y en minúsculas, para que la búsqueda "reunion" encuentre "Reunión"
const normalize = (text) => text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

// Encabezado según la vista: título grande y rango de fechas debajo (todo como texto 'YYYY-MM-DD')
function headerLabels(viewType, start, end) {
  if (viewType === VIEWS.DAY) {
    const label = formatDateLabel(start)
    return { title: `${label.charAt(0).toUpperCase()}${label.slice(1)}`, range: start === today() ? 'Hoy' : '' }
  }
  return { title: formatMonthLabel(start.slice(0, 7)), range: formatRangeLabel(start, end) }
}

// Calendario reutilizable (mi calendario, el institucional y el de un grupo: cada uno le pasa su función de carga y
// sus acciones), con FullCalendar en español, la semana en lunes y un encabezado propio:
// tarjeta con la fecha de hoy, mes y rango, buscador, ← Hoy →, vista (Mes · Semana · Día · Lista) y `actions`.
// - Mes en escritorio y Lista en celular al abrir. En escritorio la cuadrícula llena el alto disponible.
// - Pide solo el rango visible: fetchItems({ from, to }) → Promise<[item]> (debe ser estable: useCallback).
//   El buscador filtra por título lo que ya se cargó (no vuelve a pedir nada).
// - filter(item) (opcional, estable): qué elementos se muestran (ej. los filtros de "Mi calendario").
// - onItemClick(item): al tocar un elemento. onDateClick('YYYY-MM-DD') (opcional): al tocar un día.
// - refreshKey: al cambiar, vuelve a pedir lo visible (después de crear, editar o borrar algo).
// - initialDate (opcional): 'YYYY-MM-DD' donde abre.
// - onMonthChange (opcional): onMonthChange('YYYY-MM') con el mes que se está viendo (al abrir y al cambiar de mes).
// - actions (opcional): botones a la derecha del encabezado (ej. "Nueva tarea").
// - ref (opcional): { updateItem({ kind, id, ...cambios }) } cambia UN elemento ya pintado sin volver a pedir nada
//   (ej. added después de agregarlo a mi calendario).
function CalendarView({ ref, fetchItems, filter, onItemClick, onDateClick, refreshKey = 0, initialDate, onMonthChange, actions }) {
  const calendarRef = useRef(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const isDesktop = useMediaQuery(MEDIA.MD)
  const [view, setView] = useState(() => (window.matchMedia(MEDIA.MD).matches ? VIEWS.MONTH : VIEWS.LIST))
  const [labels, setLabels] = useState({ title: '', range: '' })
  const [query, setQuery] = useState('')
  const debouncedQuery = useDebounce(normalize(query.trim()), 200)

  // Lo último que llegó del servidor (rango + función de carga): buscar o cambiar un filtro no vuelve a pedirlo
  const cacheRef = useRef({ key: null, fetcher: null, items: [] })

  // FullCalendar llama a esta función cada vez que cambia el rango visible (o esta función: filtro o búsqueda)
  const loadEvents = useCallback(
    (info, success, failure) => {
      // startStr/endStr traen la hora y la zona: solo se usa la fecha. endStr es exclusivo → el día anterior.
      const from = info.startStr.slice(0, 10)
      const to = addDays(info.endStr.slice(0, 10), -1)
      const key = `${from}|${to}`
      const show = (items) =>
        success(
          items
            .filter((item) => (!filter || filter(item)) && (!debouncedQuery || normalize(item.title).includes(debouncedQuery)))
            .map(toCalendarEvent),
        )

      const cache = cacheRef.current
      if (cache.key === key && cache.fetcher === fetchItems) {
        show(cache.items)
        return
      }
      setError('')
      fetchItems({ from, to }).then(
        (items) => {
          cacheRef.current = { key, fetcher: fetchItems, items }
          show(items)
        },
        (err) => {
          setError(getErrorMessage(err))
          failure(err)
        },
      )
    },
    [fetchItems, filter, debouncedQuery],
  )

  useImperativeHandle(
    ref,
    () => ({
      updateItem(changes) {
        const event = calendarRef.current?.getApi().getEventById(calendarEventId(changes))
        if (!event) return
        const item = { ...event.extendedProps.item, ...changes }
        const style = eventStyle(item)
        Object.entries(style).forEach(([prop, value]) => event.setProp(prop, value))
        event.setProp('title', item.title)
        event.setExtendedProp('item', item)
        // La copia guardada también cambia (si no, al buscar volvería el valor anterior)
        cacheRef.current.items = cacheRef.current.items.map((cached) =>
          cached.kind === item.kind && cached.id === item.id ? item : cached,
        )
      },
    }),
    [],
  )

  // Ventanita de "+N más": FullCalendar la alinea al borde IZQUIERDO de la celda y mide al menos 240px, así que en
  // las últimas columnas se sale del calendario. Cuando aparece y no cabe, se recorre para que su borde derecho
  // quede en el de la cuadrícula (sigue encima de su día y dentro de la card).
  const gridRef = useRef(null)
  useEffect(() => {
    const container = gridRef.current
    if (!container) return
    const observer = new MutationObserver(() => {
      const popover = container.querySelector('.fc-more-popover')
      const harness = container.querySelector('.fc-view-harness')
      if (!popover || !harness) return
      const overflow = popover.getBoundingClientRect().right - harness.getBoundingClientRect().right
      if (overflow > 0) popover.style.left = `${popover.offsetLeft - overflow - 4}px`
    })
    observer.observe(container, { childList: true, subtree: true })
    return () => observer.disconnect()
  }, [])

  // Después de un cambio (refreshKey) se vuelve a pedir lo visible, sin cambiar de mes
  const firstRender = useRef(true)
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false
      return
    }
    cacheRef.current.key = null
    calendarRef.current?.getApi().refetchEvents()
  }, [refreshKey])

  const api = () => calendarRef.current?.getApi()
  const changeView = (id) => {
    setView(id)
    api()?.changeView(id)
  }

  // En escritorio la cuadrícula llena el alto de la pantalla; la lista crece con su contenido
  const fill = isDesktop && view !== VIEWS.LIST
  const now = today()

  return (
    // Sin overflow-hidden: la ventanita de "+N más" debe poder salir de la card (en la última columna se saldría por
    // la derecha y quedaba cortada). Las esquinas de abajo se recortan en el CSS de .tn-calendar.
    <section
      aria-label="Calendario"
      className="relative flex flex-col rounded-[var(--radius-panel)] border border-line bg-surface"
    >
      <header className="flex flex-wrap items-center gap-x-4 gap-y-3 border-b border-line p-4 sm:px-5">
        <div className="flex min-w-0 flex-1 items-center gap-3">
          {/* Tarjeta con la fecha de hoy */}
          <div
            aria-hidden="true"
            className="flex w-12 shrink-0 flex-col items-center overflow-hidden rounded-[10px] border border-line-strong bg-white/[0.03] text-center"
          >
            <span className="w-full border-b border-line py-0.5 text-[10px] font-semibold accent-solid">{formatShortMonth(now)}</span>
            <span className="py-0.5 text-lg leading-6 font-semibold tabular-nums text-gray-950">{Number(now.slice(8))}</span>
          </div>
          <div className="min-w-0">
            <h2 className="truncate text-lg leading-tight font-semibold tracking-title text-gray-950" aria-live="polite">
              {labels.title}
            </h2>
            {labels.range && <p className="truncate text-[13px] text-gray-500">{labels.range}</p>}
          </div>
          {loading && (
            <span aria-live="polite">
              <Loader2 className="size-4 animate-spin text-gray-500" aria-hidden="true" />
              <span className="sr-only">Cargando eventos...</span>
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label className="relative block">
            <span className="sr-only">Buscar en el calendario</span>
            <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-gray-500" aria-hidden="true" />
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Buscar"
              className="h-9 w-36 rounded-[var(--radius-control)] border border-line-strong bg-white/[0.03] pr-7 pl-8 text-sm text-gray-900 outline-none transition-[width,border-color] duration-200 placeholder:text-gray-500 focus:w-48 focus:border-primary/60 [&::-webkit-search-cancel-button]:hidden"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Borrar búsqueda"
                className="absolute top-1/2 right-1.5 -translate-y-1/2 rounded p-0.5 text-gray-500 hover:text-gray-900"
              >
                <X className="size-3.5" aria-hidden="true" />
              </button>
            )}
          </label>

          {/* ← Hoy → en un solo grupo */}
          <div className="flex h-9 items-stretch overflow-hidden rounded-[var(--radius-control)] border border-line-strong">
            <button type="button" onClick={() => api()?.prev()} aria-label="Anterior" className="px-2 text-gray-600 transition-colors hover:bg-white/[0.06] hover:text-gray-900">
              <ChevronLeft className="size-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => api()?.today()}
              className="border-x border-line-strong px-3 text-sm font-medium text-gray-800 transition-colors hover:bg-white/[0.06]"
            >
              Hoy
            </button>
            <button type="button" onClick={() => api()?.next()} aria-label="Siguiente" className="px-2 text-gray-600 transition-colors hover:bg-white/[0.06] hover:text-gray-900">
              <ChevronRight className="size-4" aria-hidden="true" />
            </button>
          </div>

          <SegmentedControl options={VIEW_OPTIONS} value={view} onChange={changeView} label="Vista del calendario" size="sm" />
          {actions}
        </div>
      </header>

      {error && (
        <p role="alert" className="m-4 mb-0 rounded-[var(--radius-control)] border border-red-500/30 bg-red-500/10 p-2.5 text-sm text-red-700">
          No se pudo cargar el calendario. {error}
        </p>
      )}

      <div ref={gridRef} className={`tn-calendar ${fill ? 'h-[calc(100dvh-23rem)] min-h-[640px] flex-auto' : ''}`}>
        <FullCalendar
          ref={calendarRef}
          plugins={PLUGINS}
          locale={esLocale}
          firstDay={1}
          initialView={view}
          initialDate={initialDate}
          headerToolbar={false}
          height={fill ? '100%' : 'auto'}
          dayMaxEvents={fill ? true : 3}
          eventDisplay="block"
          eventContent={renderContent}
          events={loadEvents}
          loading={setLoading}
          datesSet={(info) => {
            // currentStart = el día 1 del mes visible (o el inicio de la semana / el día); formatIso → texto
            const calendar = info.view.calendar
            const start = calendar.formatIso(info.view.currentStart, true).slice(0, 10)
            const end = addDays(calendar.formatIso(info.view.currentEnd, true).slice(0, 10), -1)
            setLabels(headerLabels(info.view.type, start, end))
            onMonthChange?.(start.slice(0, 7))
          }}
          eventClick={(info) => {
            info.jsEvent.preventDefault()
            onItemClick(info.event.extendedProps.item)
          }}
          dateClick={onDateClick ? (info) => onDateClick(info.dateStr.slice(0, 10)) : undefined}
          noEventsContent={debouncedQuery ? 'Ningún evento coincide con tu búsqueda' : 'No hay nada en estas fechas'}
          eventTimeFormat={{ hour: '2-digit', minute: '2-digit', hour12: false }}
          dayHeaderFormat={view === VIEWS.MONTH ? { weekday: 'short' } : { weekday: 'short', day: 'numeric' }}
          moreLinkContent={(arg) => `+${arg.num} más`}
        />
      </div>
    </section>
  )
}

export default CalendarView
