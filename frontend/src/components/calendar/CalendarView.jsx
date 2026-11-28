import { useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react'
import FullCalendar from '@fullcalendar/react'
import dayGridPlugin from '@fullcalendar/daygrid'
import listPlugin from '@fullcalendar/list'
import interactionPlugin from '@fullcalendar/interaction'
import esLocale from '@fullcalendar/core/locales/es'
import { Check, Loader2, Square, SquareCheck } from 'lucide-react'
import { getErrorMessage } from '../../api/axios.js'
import { EVENT_KINDS } from '../../constants/calendar.js'
import { addDays } from '../../utils/calendarDates.js'

const DESKTOP_QUERY = '(min-width: 768px)'
const PLUGINS = [dayGridPlugin, listPlugin, interactionPlugin]

// Un elemento del backend → un evento de FullCalendar. Las fechas siguen como TEXTO: sin hora, FullCalendar
// las toma como un día completo en la zona del navegador, así que no se mueven de día.
// En un evento de todo el día, el `end` de FullCalendar es EXCLUSIVO: para que "1 al 3" pinte el 3, se manda el 4
// (solo para mostrarlo). Un evento de varios días se pinta como barra de todo el día (la hora se ve en el detalle).
// Estilo: los EVENTOS (escolares y de grupo) son bloques de color sólido; las TAREAS llevan borde del color, fondo
// claro (el mismo color al 12 %) y una casilla (renderContent).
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

function eventStyle(item) {
  const isTask = item.kind === EVENT_KINDS.TASK
  return {
    backgroundColor: isTask ? `${item.color}33` : item.color,
    borderColor: item.color,
    textColor: isTask ? '#EEF0F2' : '#FFFFFF',
    classNames: [isTask && 'fc-task', item.is_completed && 'fc-task-done'].filter(Boolean),
  }
}

// Contenido de cada evento (mes y lista): casilla ☐/☑ en las tareas, hora (solo en el mes: la lista ya tiene su
// columna), título y ✓ si el evento escolar ya está en tu calendario (item.added).
function renderContent(arg) {
  const { item } = arg.event.extendedProps
  const isList = arg.view.type.startsWith('list')
  const TaskIcon = item.is_completed ? SquareCheck : Square
  return (
    <span className={`flex min-w-0 items-center gap-1 ${isList ? '' : 'overflow-hidden px-0.5'}`}>
      {item.kind === EVENT_KINDS.TASK && (
        <>
          <TaskIcon className="size-3.5 shrink-0" style={{ color: item.color }} aria-hidden="true" />
          <span className="sr-only">{item.is_completed ? 'Tarea completada:' : 'Tarea:'}</span>
        </>
      )}
      {!isList && arg.timeText && <span className="shrink-0 font-semibold">{arg.timeText}</span>}
      <span className={`fc-event-title min-w-0 ${isList ? 'break-words' : 'truncate'}`}>{arg.event.title}</span>
      {item.added && (
        <>
          <Check className="size-3.5 shrink-0" strokeWidth={3} aria-hidden="true" />
          <span className="sr-only">(en tu calendario)</span>
        </>
      )}
    </span>
  )
}

// Calendario reutilizable (mi calendario, el institucional y el de un grupo: cada uno le pasa su función de carga y
// sus acciones), con FullCalendar en español y la semana en lunes.
// - Vista de mes en escritorio y de lista en celular (con botones para cambiar).
// - Pide solo el rango visible: fetchItems({ from, to }) → Promise<[item]> (debe ser estable: useCallback).
// - filter(item) (opcional, estable): qué elementos se muestran (ej. los filtros de "Mi calendario").
// - onItemClick(item): al tocar un elemento. onDateClick('YYYY-MM-DD') (opcional): al tocar un día.
// - refreshKey: al cambiar, vuelve a pedir lo visible (después de crear, editar o borrar algo).
// - initialDate (opcional): 'YYYY-MM-DD' donde abre.
// - onMonthChange (opcional): onMonthChange('YYYY-MM') con el mes que se está viendo (al abrir y al cambiar de mes).
// - ref (opcional): { updateItem({ kind, id, ...cambios }) } cambia UN elemento ya pintado sin volver a pedir nada
//   (ej. added después de agregarlo a mi calendario).
function CalendarView({ ref, fetchItems, filter, onItemClick, onDateClick, refreshKey = 0, initialDate, onMonthChange }) {
  const calendarRef = useRef(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [isDesktop] = useState(() => window.matchMedia(DESKTOP_QUERY).matches)

  // FullCalendar llama a esta función cada vez que cambia el rango visible
  const loadEvents = useCallback(
    (info, success, failure) => {
      // startStr/endStr traen la hora y la zona: solo se usa la fecha. endStr es exclusivo → el día anterior.
      const from = info.startStr.slice(0, 10)
      const to = addDays(info.endStr.slice(0, 10), -1)
      setError('')
      fetchItems({ from, to }).then(
        (items) => success((filter ? items.filter(filter) : items).map(toCalendarEvent)),
        (err) => {
          setError(getErrorMessage(err))
          failure(err)
        },
      )
    },
    [fetchItems, filter],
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
      },
    }),
    [],
  )

  // Después de un cambio (refreshKey) se vuelve a pedir lo visible, sin cambiar de mes
  const firstRender = useRef(true)
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false
      return
    }
    calendarRef.current?.getApi().refetchEvents()
  }, [refreshKey])

  return (
    <div className="relative rounded-xl border border-gray-200 bg-surface p-2 shadow-sm sm:p-4">
      {error && (
        <p role="alert" className="mb-2 rounded-lg bg-red-50 p-2 text-sm text-red-700">
          No se pudo cargar el calendario. {error}
        </p>
      )}
      {loading && (
        <span className="absolute top-3 right-3 z-10" aria-live="polite">
          <Loader2 className="size-5 animate-spin text-gray-400" aria-hidden="true" />
          <span className="sr-only">Cargando eventos...</span>
        </span>
      )}
      <FullCalendar
        ref={calendarRef}
        plugins={PLUGINS}
        locale={esLocale}
        firstDay={1}
        initialView={isDesktop ? 'dayGridMonth' : 'listMonth'}
        initialDate={initialDate}
        headerToolbar={{ left: 'prev,next today', center: 'title', right: 'dayGridMonth,listMonth' }}
        buttonText={{ today: 'Hoy', month: 'Mes', list: 'Lista' }}
        height="auto"
        dayMaxEvents={3}
        eventDisplay="block"
        eventContent={renderContent}
        events={loadEvents}
        loading={setLoading}
        // currentStart = el día 1 del mes visible; formatIso lo da como texto (sin cálculos de zona horaria aquí)
        datesSet={onMonthChange ? (info) => onMonthChange(info.view.calendar.formatIso(info.view.currentStart, true).slice(0, 7)) : undefined}
        eventClick={(info) => {
          info.jsEvent.preventDefault()
          onItemClick(info.event.extendedProps.item)
        }}
        dateClick={onDateClick ? (info) => onDateClick(info.dateStr.slice(0, 10)) : undefined}
        noEventsContent="No hay nada en estas fechas"
        eventTimeFormat={{ hour: '2-digit', minute: '2-digit', hour12: false }}
      />
    </div>
  )
}

export default CalendarView
